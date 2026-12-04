
import { createHash, randomBytes } from "crypto";
import { cookies } from "next/headers";
import pool from "@/lib/db";

export const SESSION_COOKIE = "freelancepilot_session";

const SESSION_DURATION_DAYS = 7;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + SESSION_DURATION_DAYS);

  await pool.query(
    `
      INSERT INTO "UserSession" (
        "userId",
        "tokenHash",
        "expiresAt"
      )
      VALUES ($1, $2, $3)
    `,
    [userId, tokenHash, expiresAt]
  );

  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  return expiresAt;
}

export async function getAuthenticatedUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  if (!token) {
    return null;
  }

  const tokenHash = hashToken(token);

  const result = await pool.query(
    `
      SELECT
        u."id",
        u."name",
        u."email",
        u."role",
        u."phone",
        u."avatarUrl",
        u."bio",
        u."createdAt",
        u."updatedAt",
        s."id" AS "sessionId"
      FROM "UserSession" s
      INNER JOIN "User" u
        ON u."id" = s."userId"
      WHERE s."tokenHash" = $1
        AND s."expiresAt" > CURRENT_TIMESTAMP
      LIMIT 1
    `,
    [tokenHash]
  );

  return result.rows[0] ?? null;
}

export async function deleteCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  if (token) {
    await pool.query(
      `
        DELETE FROM "UserSession"
        WHERE "tokenHash" = $1
      `,
      [hashToken(token)]
    );
  }

  cookieStore.delete(SESSION_COOKIE);
}
