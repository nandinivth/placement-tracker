import { idSchema } from "@tracker/shared";
import { and, eq } from "drizzle-orm";
import type { Request, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { db } from "../db/index";
import { applicationEvents, applications } from "../db/schema";
import { HttpError } from "../lib/errors";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

const jwtOptions = { issuer: "placement-tracker", audience: "placement-tracker-api" };

export const signAccessToken = (userId: string) =>
  jwt.sign({}, env.JWT_ACCESS_SECRET, {
    ...jwtOptions, algorithm: "HS256", subject: userId, expiresIn: env.ACCESS_TOKEN_TTL_MINUTES * 60,
  });

export const requireAuth: RequestHandler = (req, _res, next) => {
  const [scheme, token] = req.headers.authorization?.split(" ") ?? [];
  if (scheme !== "Bearer" || !token) throw new HttpError(401, "Authentication required");
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { ...jwtOptions, algorithms: ["HS256"] });
    req.userId = idSchema.parse((payload as jwt.JwtPayload).sub);
  } catch {
    throw new HttpError(401, "Invalid or expired access token");
  }
  next();
};

export function userIdOf(req: Request): string {
  if (!req.userId) throw new HttpError(401, "Authentication required");
  return req.userId;
}

// Ownership checks: another user's record looks exactly like a missing one (404).
export async function ownedApplication(req: Request, id: unknown) {
  const parsed = idSchema.safeParse(id);
  const [row] = parsed.success
    ? await db.select().from(applications)
        .where(and(eq(applications.id, parsed.data), eq(applications.userId, userIdOf(req))))
    : [];
  if (!row) throw new HttpError(404, "Application not found");
  return row;
}

export async function ownedEvent(req: Request, id: unknown) {
  const parsed = idSchema.safeParse(id);
  const [row] = parsed.success
    ? await db.select().from(applicationEvents)
        .where(and(eq(applicationEvents.id, parsed.data), eq(applicationEvents.userId, userIdOf(req))))
    : [];
  if (!row) throw new HttpError(404, "Event not found");
  return row;
}
