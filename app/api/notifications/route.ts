import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUUID(value: string) {
  return UUID_REGEX.test(value);
}

// CREATE NOTIFICATION
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const { userId, title, message, type, link } = body;

    if (!userId || !isValidUUID(userId)) {
      return NextResponse.json(
        { success: false, message: "A valid userId is required." },
        { status: 400 }
      );
    }

    if (!title || typeof title !== "string" || !title.trim()) {
      return NextResponse.json(
        { success: false, message: "Notification title is required." },
        { status: 400 }
      );
    }

    if (title.length > 200) {
      return NextResponse.json(
        {
          success: false,
          message: "Notification title cannot exceed 200 characters.",
        },
        { status: 400 }
      );
    }

    if (!message || typeof message !== "string" || !message.trim()) {
      return NextResponse.json(
        { success: false, message: "Notification message is required." },
        { status: 400 }
      );
    }

    if (type !== undefined && (typeof type !== "string" || !type.trim())) {
      return NextResponse.json(
        { success: false, message: "Notification type must be a valid string." },
        { status: 400 }
      );
    }

    if (
      link !== undefined &&
      link !== null &&
      typeof link !== "string"
    ) {
      return NextResponse.json(
        { success: false, message: "Link must be a string or null." },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `
      INSERT INTO "Notification" (
        "userId",
        "title",
        "message",
        "type",
        "link"
      )
      VALUES (
        $1::uuid,
        $2,
        $3,
        COALESCE($4::"NotificationType", 'GENERAL'::"NotificationType"),
        $5
      )
      RETURNING *
      `,
      [
        userId,
        title.trim(),
        message.trim(),
        type ?? null,
        link ?? null,
      ]
    );

    return NextResponse.json(
      {
        success: true,
        message: "Notification created successfully.",
        notification: result.rows[0],
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Create notification error:", error);

    if (error.code === "22P02") {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid notification type or UUID.",
        },
        { status: 400 }
      );
    }

    if (error.code === "23503") {
      return NextResponse.json(
        {
          success: false,
          message: "The specified user does not exist.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create notification.",
      },
      { status: 500 }
    );
  }
}

// GET ALL NOTIFICATIONS FOR A USER
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    const userId = searchParams.get("userId");
    const isRead = searchParams.get("isRead");
    const type = searchParams.get("type");

    if (!userId || !isValidUUID(userId)) {
      return NextResponse.json(
        { success: false, message: "A valid userId is required." },
        { status: 400 }
      );
    }

    if (isRead !== null && isRead !== "true" && isRead !== "false") {
      return NextResponse.json(
        {
          success: false,
          message: "isRead must be either true or false.",
        },
        { status: 400 }
      );
    }

    const values: any[] = [userId];
    let query = `
      SELECT *
      FROM "Notification"
      WHERE "userId" = $1::uuid
    `;

    if (isRead !== null) {
      values.push(isRead === "true");
      query += ` AND "isRead" = $${values.length}`;
    }

    if (type !== null) {
      if (!type.trim()) {
        return NextResponse.json(
          { success: false, message: "Notification type cannot be empty." },
          { status: 400 }
        );
      }

      values.push(type);
      query += ` AND "type" = $${values.length}::"NotificationType"`;
    }

    query += ` ORDER BY "createdAt" DESC`;

    const result = await pool.query(query, values);

    return NextResponse.json(
      {
        success: true,
        message: "Notifications retrieved successfully.",
        count: result.rowCount,
        notifications: result.rows,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Get notifications error:", error);

    if (error.code === "22P02") {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid notification type or UUID.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve notifications.",
      },
      { status: 500 }
    );
  }
}
