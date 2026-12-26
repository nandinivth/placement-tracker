import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: "../.env", quiet: true });

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing. Copy .env.example to .env");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL },
  verbose: true,
});
