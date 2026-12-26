import {
  applicationFiltersSchema, createApplicationSchema, moveApplicationSchema, updateApplicationSchema, type Stage,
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

async function positionFor(tx: Tx, userId: string, id: string, stage: Stage, previousId?: string | null, nextId?: string | null) {
  const column = await tx.select({ id: applications.id, position: applications.positionIndex }).from(applications)
    .where(and(eq(applications.userId, userId), eq(applications.stage, stage), ne(applications.id, id)))
    .orderBy(asc(applications.positionIndex), asc(applications.createdAt));

  const find = (neighbour: string) => {
    const i = column.findIndex((card) => card.id === neighbour);
    if (i < 0) throw new HttpError(409, "Board is out of date; reload and try again");
    return i;
  };
  const index = previousId ? find(previousId) + 1 : nextId ? find(nextId) : column.length;
  if (previousId && nextId && find(nextId) !== index) {
    throw new HttpError(409, "Board is out of date; reload and try again");
  }

  const above = column[index - 1]?.position;
  const below = column[index]?.position;
  if (above === undefined) return below === undefined ? STEP : below - STEP;
  if (below === undefined) return above + STEP;
  const middle = (above + below) / 2;
  if (below - above > 1e-6 && middle > above && middle < below) return middle;

  // No precision left between the neighbours: renumber the column, leaving a gap at `index`.
  for (const [i, card] of column.entries()) {
    await tx.update(applications).set({ positionIndex: (i < index ? i + 1 : i + 2) * STEP })
      .where(and(eq(applications.id, card.id), eq(applications.userId, userId)));
  }
  return (index + 1) * STEP;
}

applicationsRouter.patch("/:id/move", async (req, res) => {
  const { id } = await ownedApplication(req, req.params.id);
  const { stage, previousId, nextId } = moveApplicationSchema.parse(req.body);
  const userId = userIdOf(req);

  const moved = await db.transaction(async (tx) => {
    await lockBoard(tx, userId);
    const own = and(eq(applications.id, id), eq(applications.userId, userId));
    const [current] = await tx.select().from(applications).where(own).for("update");
    if (!current) throw new HttpError(404, "Application not found");

    const positionIndex = await positionFor(tx, userId, id, stage, previousId, nextId);
    const firstApplication = !current.appliedDate && stage !== "Wishlist" && stage !== "Rejected";
    const [row] = await tx.update(applications)
      .set({ stage, positionIndex, appliedDate: firstApplication ? todayInIndia() : current.appliedDate })
      .where(own).returning();
    if (current.stage !== stage) {
      await tx.insert(statusHistory).values({ applicationId: id, fromStage: current.stage, toStage: stage });
    }
    return row;
  });
  res.json({ application: moved });
});
