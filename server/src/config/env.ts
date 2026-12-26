import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import cron from "node-cron";
import { z } from "zod";

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true });

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url(),
  CLIENT_ORIGIN: z.url().default("http://localhost:5173").transform((v) => new URL(v).origin),
  JWT_ACCESS_SECRET: z.string().min(32)
    .refine((v) => !v.startsWith("replace_with"), "Set a real random secret"),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  REMINDER_CRON: z.string().default("*/5 * * * *").refine((v) => cron.validate(v), "Invalid cron expression"),
  REMINDER_WEBHOOK_URL: z.preprocess((v) => v || undefined, z.url().optional()),
});

// Render provides the public address of the site, so it need not be typed in by hand.
const parsed = schema.safeParse({
  ...process.env,
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || process.env.RENDER_EXTERNAL_URL,
});
if (!parsed.success) {
  console.error("Invalid environment variables:\n" + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
