
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { getAuthenticatedUser } from "@/lib/auth/session";

export async function GET() {
  try {
    const user = await getAuthenticatedUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized. Please log in.",
        },
        { status: 401 }
      );
    }

    const { sessionId, ...profile } = user;

    return NextResponse.json(
      {
        success: true,
        message: "Profile retrieved successfully.",
        user: profile,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Profile retrieval error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to retrieve profile.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized. Please log in.",
        },
        { status: 401 }
      );
    }

    const body = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid profile data.",
        },
        { status: 400 }
      );
    }

    const allowedFields = ["name", "phone", "avatarUrl", "bio"];

    const updates: string[] = [];
    const values: unknown[] = [];

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(body, field)) {
        const value = body[field];

        if (value !== null && typeof value !== "string") {
          return NextResponse.json(
            {
              success: false,
              message: `Invalid ${field} value.`,
            },
            { status: 400 }
          );
        }

        if (field === "name") {
          if (
            typeof value !== "string" ||
            value.trim().length < 2 ||
            value.trim().length > 150
          ) {
            return NextResponse.json(
              {
                success: false,
                message:
                  "Name must contain between 2 and 150 characters.",
              },
              { status: 400 }
            );
          }
        }

        if (field === "phone" && typeof value === "string" && value.length > 30) {
          return NextResponse.json(
            {
              success: false,
              message: "Phone number cannot exceed 30 characters.",
            },
            { status: 400 }
          );
        }

        if (field === "bio" && typeof value === "string" && value.length > 500) {
          return NextResponse.json(
            {
              success: false,
              message: "Bio cannot exceed 500 characters.",
            },
            { status: 400 }
          );
        }

        if (
          field === "avatarUrl" &&
          typeof value === "string" &&
          value.length > 2048
        ) {
          return NextResponse.json(
            {
              success: false,
              message: "Avatar URL is too long.",
            },
            { status: 400 }
          );
        }

        values.push(
          typeof value === "string" ? value.trim() : null
        );

        updates.push(`"${field}" = $${values.length}`);
      }
    }

    if (updates.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "No valid profile fields provided.",
        },
        { status: 400 }
      );
    }

    updates.push(`"updatedAt" = CURRENT_TIMESTAMP`);

    values.push(user.id);

    const result = await pool.query(
      `
        UPDATE "User"
        SET ${updates.join(", ")}
        WHERE "id" = $${values.length}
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
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "User profile could not be found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Profile updated successfully.",
        user: result.rows[0],
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Profile update error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update profile.",
      },
      { status: 500 }
    );
  }
}