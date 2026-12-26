import { and, eq, gt, isNull, ne, sql } from "drizzle-orm";
import cron from "node-cron";
import { env } from "../config/env";
import { db } from "../db/index";
import { applicationEvents, notificationLogs, users } from "../db/schema";
import { notifiers } from "../lib/notifier";

export async function runReminders(): Promise<void> {
  const due = await db
    .select({ event: applicationEvents, email: users.email })
    .from(applicationEvents)
    .innerJoin(users, eq(users.id, applicationEvents.userId))
    .where(and(
      isNull(applicationEvents.completedAt),
      gt(applicationEvents.scheduledAt, new Date()),
      sql`${applicationEvents.scheduledAt} - make_interval(hours => ${applicationEvents.reminderOffsetHours}) <= now()`,
    ));

  for (const { event, email } of due) {
    for (const notifier of notifiers) {
      const key = and(eq(notificationLogs.eventId, event.id), eq(notificationLogs.channel, notifier.channel));
      await db.insert(notificationLogs)
        .values({ userId: event.userId, eventId: event.id, channel: notifier.channel })
        .onConflictDoNothing();

      await db.transaction(async (tx) => {
        // Locked or already sent rows are skipped, so parallel workers do not send twice.
        const [log] = await tx.select().from(notificationLogs)
          .where(and(key, ne(notificationLogs.status, "Sent"))).for("update", { skipLocked: true });
        if (!log) return;
        let status: "Sent" | "Failed" = "Sent";
        try {
          await notifier.send({
            idempotencyKey: log.id,
            to: email,
            subject: `Reminder: ${event.title}`,
            body: `Scheduled for ${event.scheduledAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST`,
          });
        } catch (error) {
          status = "Failed"; // retried on the next run until the event time passes
          console.error(`Reminder for event ${event.id} failed`, error);
        }
        await tx.update(notificationLogs)
          .set({ status, sentAt: status === "Sent" ? new Date() : null }).where(eq(notificationLogs.id, log.id));
      });
    }
  }
}

export function startReminderJob() {
  const run = () => runReminders().catch((error) => console.error("Reminder job failed", error));
  const task = cron.schedule(env.REMINDER_CRON, run, { noOverlap: true });
  void run();
  return task;
}
