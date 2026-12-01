import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUUID(value: string) {
  return UUID_REGEX.test(value);
}

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET ONE NOTIFICATION
export async function GET(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");

    if (!isValidUUID(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid notification ID." },
        { status: 400 }
      );
    }

    if (!userId || !isValidUUID(userId)) {
      return NextResponse.json(
        { success: false, message: "A valid userId is required." },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `
      SELECT *
      FROM "Notification"
      WHERE "id" = $1::uuid
        AND "userId" = $2::uuid
      `,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Notification not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Notification retrieved successfully.",
        notification: result.rows[0],
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Get notification error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve notification.",
      },
      { status: 500 }
    );
  }
}

// UPDATE NOTIFICATION
export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const { userId, title, message, type, link, isRead } = body;

    if (!isValidUUID(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid notification ID." },
        { status: 400 }
      );
    }

    if (!userId || !isValidUUID(userId)) {
      return NextResponse.json(
        { success: false, message: "A valid userId is required." },
        { status: 400 }
      );
    }

    const allowedFields = ["title", "message", "type", "link", "isRead"];
    const suppliedFields = allowedFields.filter((field) =>
      Object.prototype.hasOwnProperty.call(body, field)
    );

    if (suppliedFields.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Provide at least one notification field to update.",
        },
        { status: 400 }
      );
    }

    if (
      Object.keys(body).some(
        (field) => field !== "userId" && !allowedFields.includes(field)
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "One or more fields cannot be updated.",
        },
        { status: 400 }
      );
    }

    if (
      Object.prototype.hasOwnProperty.call(body, "title") &&
      (typeof title !== "string" || !title.trim() || title.length > 200)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Title must be a non-empty string of at most 200 characters.",
        },
        { status: 400 }
      );
    }

    if (
      Object.prototype.hasOwnProperty.call(body, "message") &&
      (typeof message !== "string" || !message.trim())
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Message must be a non-empty string.",
        },
        { status: 400 }
      );
    }

    if (
      Object.prototype.hasOwnProperty.call(body, "type") &&
      (typeof type !== "string" || !type.trim())
    ) {
      return NextResponse.json(
        { success: false, message: "A valid notification type is required." },
        { status: 400 }
      );
    }

    if (
      Object.prototype.hasOwnProperty.call(body, "link") &&
      link !== null &&
      typeof link !== "string"
    ) {
      return NextResponse.json(
        { success: false, message: "Link must be a string or null." },
        { status: 400 }
      );
    }

    if (
      Object.prototype.hasOwnProperty.call(body, "isRead") &&
      typeof isRead !== "boolean"
    ) {
      return NextResponse.json(
        { success: false, message: "isRead must be true or false." },
        { status: 400 }
      );
    }

    const values: any[] = [id, userId];
    const updates: string[] = [];

    if (Object.prototype.hasOwnProperty.call(body, "title")) {
      values.push(title.trim());
      updates.push(`"title" = $${values.length}`);
    }

    if (Object.prototype.hasOwnProperty.call(body, "message")) {
      values.push(message.trim());
      updates.push(`"message" = $${values.length}`);
    }

    if (Object.prototype.hasOwnProperty.call(body, "type")) {
      values.push(type);
      updates.push(
        `"type" = $${values.length}::"NotificationType"`
      );
    }

    if (Object.prototype.hasOwnProperty.call(body, "link")) {
      values.push(link);
      updates.push(`"link" = $${values.length}`);
    }

    if (Object.prototype.hasOwnProperty.call(body, "isRead")) {
      values.push(isRead);
      updates.push(`"isRead" = $${values.length}`);

      if (isRead === true) {
        updates.push(`"readAt" = CURRENT_TIMESTAMP`);
      } else {
        updates.push(`"readAt" = NULL`);
      }
    }

    const query = `
      UPDATE "Notification"
      SET ${updates.join(", ")}
      WHERE "id" = $1::uuid
        AND "userId" = $2::uuid
      RETURNING *
    `;

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Notification not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Notification updated successfully.",
        notification: result.rows[0],
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Update notification error:", error);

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
        message: "Failed to update notification.",
      },
      { status: 500 }
    );
  }
}

// DELETE NOTIFICATION
export async function DELETE(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");

    if (!isValidUUID(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid notification ID." },
        { status: 400 }
      );
    }

    if (!userId || !isValidUUID(userId)) {
      return NextResponse.json(
        { success: false, message: "A valid userId is required." },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `
      DELETE FROM "Notification"
      WHERE "id" = $1::uuid
        AND "userId" = $2::uuid
      RETURNING *
      `,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Notification not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Notification deleted successfully.",
        notification: result.rows[0],
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Delete notification error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to delete notification.",
      },
      { status: 500 }
    );
  }
}
