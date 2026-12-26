import {
  applicationFiltersSchema, createApplicationSchema, createEventSchema, moveApplicationSchema, updateApplicationSchema, type Stage,
} from "@tracker/shared";
import { and, asc, eq, ilike, max, ne, or } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index";
import { applicationEvents, applications, statusHistory, users } from "../db/schema";
import { HttpError } from "../lib/errors";
import { ownedApplication, requireAuth, userIdOf } from "../middleware/auth";

export const applicationsRouter = Router();
applicationsRouter.use(requireAuth);

const STEP = 1024;
const todayInIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const toDate = (value: string | null | undefined) => (value == null ? value : new Date(value));
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Serialises board changes per user, so two requests cannot pick the same position.
const lockBoard = (tx: Tx, userId: string) =>
  tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");

applicationsRouter.get("/", async (req, res) => {
  const f = applicationFiltersSchema.parse(req.query);
  const pattern = f.q ? `%${f.q.replace(/[\\%_]/g, "\\$&")}%` : undefined;
  const rows = await db.select().from(applications).where(and(
    eq(applications.userId, userIdOf(req)),
    f.stage && eq(applications.stage, f.stage),
    f.job_type && eq(applications.jobType, f.job_type),
    f.priority && eq(applications.priority, f.priority),
    f.work_mode && eq(applications.workMode, f.work_mode),
    pattern ? or(
      ilike(applications.companyName, pattern), ilike(applications.roleTitle, pattern),
      ilike(applications.location, pattern), ilike(applications.notes, pattern),
    ) : undefined,
  )).orderBy(asc(applications.stage), asc(applications.positionIndex), asc(applications.createdAt));
  res.json({ applications: rows });
});

applicationsRouter.post("/", async (req, res) => {
  const { deadlineAt, ...input } = createApplicationSchema.parse(req.body);
  const userId = userIdOf(req);
  const created = await db.transaction(async (tx) => {
    await lockBoard(tx, userId);
    const [last] = await tx.select({ value: max(applications.positionIndex) }).from(applications)
      .where(and(eq(applications.userId, userId), eq(applications.stage, input.stage)));
    const [row] = await tx.insert(applications).values({
      ...input,
      userId,
      deadlineAt: toDate(deadlineAt),
      appliedDate: input.appliedDate ?? (["Wishlist", "Rejected"].includes(input.stage) ? null : todayInIndia()),
      positionIndex: (last?.value ?? 0) + STEP,
    }).returning();
    await tx.insert(statusHistory).values({ applicationId: row.id, toStage: row.stage });
    return row;
  });
  res.status(201).json({ application: created });
});

applicationsRouter.get("/:id", async (req, res) => {
  const application = await ownedApplication(req, req.params.id);
  const [events, history] = await Promise.all([
    db.select().from(applicationEvents).where(eq(applicationEvents.applicationId, application.id))
      .orderBy(asc(applicationEvents.scheduledAt)),
    db.select().from(statusHistory).where(eq(statusHistory.applicationId, application.id))
      .orderBy(asc(statusHistory.changedAt)),
  ]);
  res.json({ application, events, history });
});

applicationsRouter.patch("/:id", async (req, res) => {
  const { id } = await ownedApplication(req, req.params.id);
  const { deadlineAt, ...input } = updateApplicationSchema.parse(req.body);
  const [row] = await db.update(applications).set({ ...input, deadlineAt: toDate(deadlineAt) })
    .where(and(eq(applications.id, id), eq(applications.userId, userIdOf(req)))).returning();
  res.json({ application: row });
});

applicationsRouter.delete("/:id", async (req, res) => {
  const { id } = await ownedApplication(req, req.params.id);
  await db.delete(applications).where(and(eq(applications.id, id), eq(applications.userId, userIdOf(req))));
  res.status(204).end();
});

// When repeated midpoints leave no room between two cards, renumber the column.
async function rebalanceIfCrowded(tx: Tx, userId: string, stage: Stage) {
  const column = await tx.select({ id: applications.id, position: applications.positionIndex }).from(applications)
    .where(and(eq(applications.userId, userId), eq(applications.stage, stage)))
    .orderBy(asc(applications.positionIndex), asc(applications.createdAt));
  if (!column.some((card, i) => i > 0 && card.position - column[i - 1].position < 1e-6)) return;
  for (const [i, card] of column.entries()) {
    await tx.update(applications).set({ positionIndex: (i + 1) * STEP })
      .where(and(eq(applications.id, card.id), eq(applications.userId, userId)));
  }
}

applicationsRouter.patch("/:id/move", async (req, res) => {
  const { id } = await ownedApplication(req, req.params.id);
  const { stage, position_index } = moveApplicationSchema.parse(req.body);
  const userId = userIdOf(req);

  const moved = await db.transaction(async (tx) => {
    await lockBoard(tx, userId);
    const own = and(eq(applications.id, id), eq(applications.userId, userId));
    const [current] = await tx.select().from(applications).where(own).for("update");
    if (!current) throw new HttpError(404, "Application not found");

    const firstApplication = !current.appliedDate && stage !== "Wishlist" && stage !== "Rejected";
    await tx.update(applications)
      .set({ stage, positionIndex: position_index, appliedDate: firstApplication ? todayInIndia() : current.appliedDate })
      .where(own);
    if (current.stage !== stage) {
      await tx.insert(statusHistory).values({ applicationId: id, fromStage: current.stage, toStage: stage });
    }
    await rebalanceIfCrowded(tx, userId, stage);
    const [row] = await tx.select().from(applications).where(own);
    return row;
  });
  res.json({ application: moved });
});

applicationsRouter.get("/:id/events", async (req, res) => {
  const { id } = await ownedApplication(req, req.params.id);
  const events = await db.select().from(applicationEvents)
    .where(and(eq(applicationEvents.applicationId, id), eq(applicationEvents.userId, userIdOf(req))))
    .orderBy(asc(applicationEvents.scheduledAt));
  res.json({ events });
});

applicationsRouter.post("/:id/events", async (req, res) => {
  const { id } = await ownedApplication(req, req.params.id);
  const { scheduledAt, ...input } = createEventSchema.parse({ ...req.body, applicationId: id });
  const [event] = await db.insert(applicationEvents)
    .values({ ...input, userId: userIdOf(req), scheduledAt: new Date(scheduledAt) }).returning();
  res.status(201).json({ event });
});
