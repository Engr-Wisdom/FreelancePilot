
import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "crypto";
import pool from "@/lib/db";

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const email =
            typeof body.email === "string"
                ? body.email.trim().toLowerCase()
                : "";

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Please provide a valid email address.",
                },
                { status: 400 }
            );
        }

        // Find the account associated with the email.
        const userResult = await pool.query(
            `SELECT "id", "email"
             FROM "User"
             WHERE LOWER("email") = $1
             LIMIT 1`,
            [email]
        );

        // Use the same response whether the account exists or not.
        if (userResult.rows.length === 0) {
            return NextResponse.json({
                success: true,
                message:
                    "If an account exists with this email, a password reset link will be generated.",
            });
        }

        const user = userResult.rows[0];

        // Generate a cryptographically secure reset token.
        const resetToken = randomBytes(32).toString("hex");

        // Store only the SHA-256 hash of the token.
        const tokenHash = createHash("sha256")
            .update(resetToken)
            .digest("hex");

        // Token expires after 15 minutes.
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

        // Remove previous reset tokens for this user.
        await pool.query(
            `DELETE FROM "PasswordResetToken"
             WHERE "userId" = $1`,
            [user.id]
        );

        // Save the new reset token.
        await pool.query(
            `INSERT INTO "PasswordResetToken"
                ("userId", "tokenHash", "expiresAt")
             VALUES ($1, $2, $3)`,
            [user.id, tokenHash, expiresAt]
        );

        // Construct the password-reset URL.
        const appUrl =
            process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

        const resetLink =
            `${appUrl}/reset-password?token=${resetToken}`;

        // Development only: log the link because email delivery
        // has not yet been configured.
        if (process.env.NODE_ENV !== "production") {
            console.log("Password reset link:", resetLink);
        }

        return NextResponse.json({
            success: true,
            message:
                "If an account exists with this email, a password reset link will be generated.",
        });
    } catch (error) {
        console.error("Forgot password error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Unable to process your password reset request.",
            },
            { status: 500 }
        );
    }
}