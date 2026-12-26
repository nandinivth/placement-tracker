import { STAGES, type Stage } from "@tracker/shared";
import { asc, eq, getTableColumns } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index";
import { applications, statusHistory } from "../db/schema";
import { requireAuth, userIdOf } from "../middleware/auth";

export const statsRouter = Router();
statsRouter.use(requireAuth);

const DAY = 86_400_000;
const ACTIVE: Stage[] = ["Applied", "OA", "Technical", "HR"];
const RESPONSES: Stage[] = ["OA", "Technical", "HR", "Offer", "Rejected"];
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);

function mondayOf(date: Date): string {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

statsRouter.get("/summary", async (req, res) => {
  const userId = userIdOf(req);
  const [apps, history] = await Promise.all([
    db.select().from(applications).where(eq(applications.userId, userId)),
    db.select(getTableColumns(statusHistory)).from(statusHistory)
      .innerJoin(applications, eq(applications.id, statusHistory.applicationId))
      .where(eq(applications.userId, userId)).orderBy(asc(statusHistory.changedAt)),
  ]);
  const byApp = Map.groupBy(history, (h) => h.applicationId);

  const facts = apps.map((app) => {
    const log = byApp.get(app.id) ?? [];
    const reached = new Set<Stage>([app.stage, ...log.map((h) => h.toStage)]);
    const interviewed = reached.has("Technical") || reached.has("HR");
    const offered = reached.has("Offer");
    const applied = Boolean(app.appliedDate) || interviewed || offered || reached.has("Applied") || reached.has("OA");
    const appliedAt = log.find((h) => h.toStage === "Applied")?.changedAt
      ?? (app.appliedDate ? new Date(`${app.appliedDate}T00:00:00+05:30`) : undefined);
    const response = appliedAt && log.find((h) => RESPONSES.includes(h.toStage) && h.changedAt >= appliedAt);
    const responseDays = response ? (response.changedAt.getTime() - appliedAt.getTime()) / DAY : undefined;
    return { app, reached, applied, interviewed, offered, responseDays };
  });

  const applied = facts.filter((f) => f.applied);
  const oa = facts.filter((f) => f.reached.has("OA"));
  const times = facts.flatMap((f) => (f.responseDays === undefined ? [] : [f.responseDays]));

  // Each funnel step includes everyone who got further, even if they skipped the step.
  const funnel = [
    { stage: "Applied", count: applied.length },
    { stage: "OA", count: facts.filter((f) => f.reached.has("OA") || f.interviewed || f.offered).length },
    { stage: "Interview", count: facts.filter((f) => f.interviewed || f.offered).length },
    { stage: "Offer", count: facts.filter((f) => f.offered).length },
  ];

  const thisMonday = new Date(`${mondayOf(new Date(Date.now() + 5.5 * 3_600_000))}T00:00:00Z`).getTime();
  const weekly = Array.from({ length: 12 }, (_, i) => {
    const weekStart = new Date(thisMonday - (11 - i) * 7 * DAY).toISOString().slice(0, 10);
    const count = apps.filter((a) => a.appliedDate && mondayOf(new Date(a.appliedDate)) === weekStart).length;
    return { weekStart, count };
  });

  const sources = [...Map.groupBy(applied, (f) => f.app.sourcePortal || "Unknown")]
    .map(([source, group]) => ({
      source,
      applications: group.length,
      interviews: group.filter((f) => f.interviewed).length,
      offers: group.filter((f) => f.offered).length,
    }))
    .sort((a, b) => b.applications - a.applications);

  res.json({
    kpis: {
      total: apps.length,
      activePipeline: apps.filter((a) => ACTIVE.includes(a.stage)).length,
      oaToInterviewPercent: percent(oa.filter((f) => f.interviewed || f.offered).length, oa.length),
      offerRatePercent: percent(applied.filter((f) => f.offered).length, applied.length),
      avgDaysToResponse: times.length ? Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 10) / 10 : null,
    },
    charts: {
      currentStages: STAGES.map((stage) => ({ stage, count: apps.filter((a) => a.stage === stage).length })),
      funnel,
      weekly,
      sources,
    },
  });
});
