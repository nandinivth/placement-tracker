import { createEventSchema, eventFiltersSchema, updateEventSchema } from "@tracker/shared";
import { and, asc, eq, getTableColumns, isNotNull, isNull, lte } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index";
import { applicationEvents, applications, notificationLogs } from "../db/schema";
import { ownedApplication, ownedEvent, requireAuth, userIdOf } from "../middleware/auth";

export const eventsRouter = Router();
eventsRouter.use(requireAuth);

const withApplication = () => db
  .select({ ...getTableColumns(applicationEvents), companyName: applications.companyName, roleTitle: applications.roleTitle })
  .from(applicationEvents)
  .innerJoin(applications, eq(applications.id, applicationEvents.applicationId));

eventsRouter.get("/", async (req, res) => {
  const f = eventFiltersSchema.parse(req.query);
  const events = await withApplication().where(and(
    eq(applicationEvents.userId, userIdOf(req)),
    f.applicationId ? eq(applicationEvents.applicationId, f.applicationId) : undefined,
    f.completed === "true" ? isNotNull(applicationEvents.completedAt) : undefined,
    f.completed === "false" ? isNull(applicationEvents.completedAt) : undefined,
  )).orderBy(asc(applicationEvents.scheduledAt));
  res.json({ events });
});

// Buckets do not overlap: next72h means 24-72h away, next7d means 72h-7d away.
eventsRouter.get("/due-soon", async (req, res) => {
  const now = Date.now();
  const hours = (n: number) => now + n * 3_600_000;
  const rows = await withApplication().where(and(
    eq(applicationEvents.userId, userIdOf(req)),
    isNull(applicationEvents.completedAt),
    lte(applicationEvents.scheduledAt, new Date(hours(168))),
  )).orderBy(asc(applicationEvents.scheduledAt));
  const between = (from: number, to: number) =>
    rows.filter((e) => e.scheduledAt.getTime() > from && e.scheduledAt.getTime() <= to);
  res.json({
    overdue: between(-Infinity, now),
    next24h: between(now, hours(24)),
    next72h: between(hours(24), hours(72)),
    next7d: between(hours(72), hours(168)),
  });
});

eventsRouter.post("/", async (req, res) => {
  const { scheduledAt, ...input } = createEventSchema.parse(req.body);
  await ownedApplication(req, input.applicationId);
  const [event] = await db.insert(applicationEvents)
    .values({ ...input, userId: userIdOf(req), scheduledAt: new Date(scheduledAt) }).returning();
  res.status(201).json({ event });
});

eventsRouter.get("/:id", async (req, res) => {
  res.json({ event: await ownedEvent(req, req.params.id) });
});

eventsRouter.patch("/:id", async (req, res) => {
  const current = await ownedEvent(req, req.params.id);
  const { scheduledAt, completed, ...input } = updateEventSchema.parse(req.body);
  const newTime = scheduledAt ? new Date(scheduledAt) : undefined;
  const rescheduled =
    (newTime && newTime.getTime() !== current.scheduledAt.getTime()) ||
    (input.reminderOffsetHours !== undefined && input.reminderOffsetHours !== current.reminderOffsetHours);

  const event = await db.transaction(async (tx) => {
    const [row] = await tx.update(applicationEvents).set({
      ...input,
      scheduledAt: newTime,
      completedAt: completed === undefined ? undefined : completed ? current.completedAt ?? new Date() : null,
    }).where(and(eq(applicationEvents.id, current.id), eq(applicationEvents.userId, userIdOf(req)))).returning();
    // A new time needs a new reminder, so forget the earlier send.
    if (rescheduled) await tx.delete(notificationLogs).where(eq(notificationLogs.eventId, current.id));
    return row;
  });
  res.json({ event });
});

eventsRouter.delete("/:id", async (req, res) => {
  const { id } = await ownedEvent(req, req.params.id);
  await db.delete(applicationEvents)
    .where(and(eq(applicationEvents.id, id), eq(applicationEvents.userId, userIdOf(req))));
  res.status(204).end();
});
