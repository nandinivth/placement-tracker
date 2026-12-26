import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { z, ZodError } from "zod";
import { env } from "./config/env";
import { pool } from "./db/index";
import { startReminderJob } from "./jobs/reminders";
import { HttpError } from "./lib/errors";
import { applicationsRouter } from "./routes/applications";
import { authRouter } from "./routes/auth";
import { eventsRouter } from "./routes/events";
import { statsRouter } from "./routes/stats";

const app = express();
app.disable("x-powered-by");
// The host's proxy sits in front, so rate limits need the real visitor address.
if (env.NODE_ENV === "production") app.set("trust proxy", 1);
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
// CORS does not stop a request from being sent, so reject writes from other origins.
app.use((req, _res, next) => {
  const { origin } = req.headers;
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && origin && origin !== env.CLIENT_ORIGIN) {
    throw new HttpError(403, "Origin not allowed");
  }
  next();
});
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.get("/api/health", async (_req, res) => {
  await pool.query("select 1");
  res.json({ status: "ok" });
});
app.use("/api/auth", authRouter);
app.use("/api/applications", applicationsRouter);
app.use("/api/events", eventsRouter);
app.use("/api/stats", statsRouter);
// In production this one server also serves the built React app.
const clientDir = fileURLToPath(new URL("../../client/dist", import.meta.url));
if (env.NODE_ENV === "production" && existsSync(clientDir)) {
  app.use(express.static(clientDir));
  app.use((req, res, next) => {
    if (req.method !== "GET" || /^\/api(\/|$)/.test(req.path)) return next();
    res.sendFile("index.html", { root: clientDir });
  });
}
app.use(() => {
  throw new HttpError(404, "Route not found");
});

const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ZodError) {
    res.status(400).json({ error: "Validation failed", details: z.flattenError(error) });
    return;
  }
  // HttpError and body-parser errors both carry a status.
  const status = typeof error?.status === "number" ? error.status : 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status >= 500 ? "Internal server error" : error.message });
};
app.use(errorHandler);

const server = app.listen(env.API_PORT, (error) => {
  if (error) {
    console.error("Server failed to start", error);
    process.exit(1);
  }
  console.log(`API listening on http://localhost:${env.API_PORT}`);
});
const reminders = startReminderJob();

function shutdown() {
  void reminders.stop();
  server.close(() => void pool.end().then(() => process.exit(0)));
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
