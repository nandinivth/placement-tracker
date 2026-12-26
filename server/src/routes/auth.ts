import { createHash, randomBytes, randomUUID } from "node:crypto";
import { loginSchema, registerSchema } from "@tracker/shared";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { Router, type CookieOptions, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { env } from "../config/env";
import { db } from "../db/index";
import { refreshTokens, users } from "../db/schema";
import { HttpError } from "../lib/errors";
import { requireAuth, signAccessToken, userIdOf } from "../middleware/auth";

export const authRouter = Router();

const COOKIE = "refresh_token";
const cookieOptions: CookieOptions = {
  httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth",
};
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false });
const dummyHash = bcrypt.hashSync(randomUUID(), 12);

type User = typeof users.$inferSelect;
type Executor = Pick<typeof db, "insert">;
const publicUser = ({ passwordHash: _hidden, ...user }: User) => user;

async function createRefreshToken(executor: Executor, userId: string, familyId: string = randomUUID()) {
  const token = randomBytes(48).toString("base64url");
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  await executor.insert(refreshTokens).values({ userId, familyId, tokenHash: sha256(token), expiresAt });
  return { token, expiresAt };
}

async function startSession(res: Response, user: User, status = 200) {
  const { token, expiresAt } = await createRefreshToken(db, user.id);
  res.cookie(COOKIE, token, { ...cookieOptions, expires: expiresAt });
  res.status(status).json({ user: publicUser(user), accessToken: signAccessToken(user.id) });
}

authRouter.post("/register", limiter, async (req, res) => {
  const { password, ...input } = registerSchema.parse(req.body);
  const [user] = await db.insert(users)
    .values({ ...input, passwordHash: await bcrypt.hash(password, 12) })
    .onConflictDoNothing().returning();
  if (!user) throw new HttpError(409, "Email is already registered");
  await startSession(res, user, 201);
});

authRouter.post("/login", limiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const [user] = await db.select().from(users).where(sql`lower(${users.email}) = ${email}`);
  // Compare even for unknown emails so response time does not reveal who is registered.
  const valid = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
  if (!user || !valid) throw new HttpError(401, "Invalid email or password");
  await startSession(res, user);
});

authRouter.post("/refresh", async (req, res) => {
  const token: unknown = req.cookies?.[COOKIE];
  if (typeof token !== "string") throw new HttpError(401, "Refresh token missing");

  const session = await db.transaction(async (tx) => {
    // The row lock makes two simultaneous refreshes run one after the other.
    const [current] = await tx.select().from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, sha256(token))).for("update");
    if (!current) return null;
    if (current.revokedAt) {
      // A used token came back: assume theft and end that whole login.
      await tx.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.familyId, current.familyId));
      return null;
    }
    if (current.expiresAt <= new Date()) return null;
    await tx.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.id, current.id));
    return { userId: current.userId, ...(await createRefreshToken(tx, current.userId, current.familyId)) };
  });

  if (!session) {
    res.clearCookie(COOKIE, cookieOptions);
    throw new HttpError(401, "Invalid or expired refresh token");
  }
  res.cookie(COOKIE, session.token, { ...cookieOptions, expires: session.expiresAt });
  res.json({ accessToken: signAccessToken(session.userId) });
});

authRouter.post("/logout", async (req, res) => {
  const token: unknown = req.cookies?.[COOKIE];
  if (typeof token === "string") {
    const [current] = await db.select().from(refreshTokens).where(eq(refreshTokens.tokenHash, sha256(token)));
    if (current) {
      await db.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.familyId, current.familyId));
    }
  }
  res.clearCookie(COOKIE, cookieOptions).status(204).end();
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const [user] = await db.select().from(users).where(eq(users.id, userIdOf(req)));
  if (!user) throw new HttpError(401, "User no longer exists");
  res.json({ user: publicUser(user) });
});
