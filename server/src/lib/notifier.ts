import { env } from "../config/env";

export interface Reminder {
  idempotencyKey: string;
  to: string;
  subject: string;
  body: string;
}

export interface Notifier {
  channel: "Email" | "Push";
  send(reminder: Reminder): Promise<void>;
}

// Stub: prints instead of emailing. Replace the body of send() with your mail provider.
const consoleEmail: Notifier = {
  channel: "Email",
  async send(reminder) {
    console.log(`[email stub] to=${reminder.to} subject="${reminder.subject}" ${reminder.body}`);
  },
};

const webhook = (url: string): Notifier => ({
  channel: "Push",
  async send(reminder) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": reminder.idempotencyKey },
      body: JSON.stringify(reminder),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Webhook returned ${response.status}`);
  },
});

export const notifiers: Notifier[] = [
  consoleEmail,
  ...(env.REMINDER_WEBHOOK_URL ? [webhook(env.REMINDER_WEBHOOK_URL)] : []),
];
