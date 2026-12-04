
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  const client = await pool.connect();

  try {
    const body = await request.json();

    const { name, email, password } = body;

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return NextResponse.json(
        { success: false, message: "Name, email, and password are required." },
        { status: 400 }
      );
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2 || cleanName.length > 150) {
      return NextResponse.json(
        { success: false, message: "Name must be between 2 and 150 characters." },
        { status: 400 }
      );
    }

    if (
      cleanEmail.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return NextResponse.json(
        { success: false, message: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 8 || password.length > 128) {
      return NextResponse.json(
        { success: false, message: "Password must be between 8 and 128 characters." },
        { status: 400 }
      );
    }

    const existingUser = await client.query(
      `SELECT "id" FROM "User" WHERE "email" = $1`,
      [cleanEmail]
    );

    if (existingUser.rows.length > 0) {
      return NextResponse.json(
        { success: false, message: "Email address is already registered." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    await client.query("BEGIN");

    const result = await client.query(
      `
        INSERT INTO "User" (
          "name",
          "email",
          "passwordHash"
        )
        VALUES ($1, $2, $3)
        RETURNING
          "id",
          "name",
          "email",
          "role",
          "phone",
          "avatarUrl",
          "bio",
          "createdAt",
          "updatedAt"
      `,
      [cleanName, cleanEmail, passwordHash]
    );

    const user = result.rows[0];

    const token = await import("crypto").then(({ randomBytes, createHash }) => {
      const value = randomBytes(32).toString("hex");
      return {
        value,
        hash: createHash("sha256").update(value).digest("hex"),
      };
    });

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await client.query(
      `
        INSERT INTO "UserSession" (
          "userId",
          "tokenHash",
          "expiresAt"
        )
        VALUES ($1, $2, $3)
      `,
      [user.id, token.hash, expiresAt]
    );

    await client.query("COMMIT");

    const response = NextResponse.json(
      {
        success: true,
        message: "Account created successfully.",
        user,
      },
      { status: 201 }
    );

    response.cookies.set("freelancepilot_session", token.value, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: expiresAt,
    });

    return response;
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Signup error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to create your account." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
