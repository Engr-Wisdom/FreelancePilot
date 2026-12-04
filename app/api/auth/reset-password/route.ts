
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import pool from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";

export async function POST(request: NextRequest) {
  const client = await pool.connect();

  try {
    const body = await request.json();

    const { token, password } = body;

    // Validate request fields.
    if (
      typeof token !== "string" ||
      typeof password !== "string" ||
      !token.trim() ||
      password.length < 8
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "A valid reset token and a password of at least 8 characters are required.",
        },
        { status: 400 }
      );
    }

    // Hash the submitted reset token.
    const tokenHash = createHash("sha256")
      .update(token.trim())
      .digest("hex");

    await client.query("BEGIN");

    // Find a valid, unused, non-expired reset token.
    const tokenResult = await client.query(
      `
        SELECT "id", "userId"
        FROM "PasswordResetToken"
        WHERE "tokenHash" = $1
          AND "expiresAt" > CURRENT_TIMESTAMP
          AND "usedAt" IS NULL
        FOR UPDATE
      `,
      [tokenHash]
    );

    if (tokenResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message: "Invalid or expired password reset token.",
        },
        { status: 400 }
      );
    }

    const resetToken = tokenResult.rows[0];

    // Hash the new password using the existing password utility.
    const newPasswordHash = await hashPassword(password);

    // Update the user's password.
    const updateResult = await client.query(
      `
        UPDATE "User"
        SET
          "passwordHash" = $1,
          "updatedAt" = CURRENT_TIMESTAMP
        WHERE "id" = $2
        RETURNING "id"
      `,
      [newPasswordHash, resetToken.userId]
    );

    if (updateResult.rows.length === 0) {
      throw new Error("User account associated with reset token was not found.");
    }

    // Mark the reset token as used.
    await client.query(
      `
        UPDATE "PasswordResetToken"
        SET "usedAt" = CURRENT_TIMESTAMP
        WHERE "id" = $1
      `,
      [resetToken.id]
    );

    // Invalidate all other reset tokens belonging to this user.
    await client.query(
      `
        DELETE FROM "PasswordResetToken"
        WHERE "userId" = $1
          AND "id" != $2
      `,
      [resetToken.userId, resetToken.id]
    );

    await client.query("COMMIT");

    return NextResponse.json(
      {
        success: true,
        message: "Password reset successfully. You can now log in with your new password.",
      },
      { status: 200 }
    );
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Reset password error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to reset password.",
      },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}