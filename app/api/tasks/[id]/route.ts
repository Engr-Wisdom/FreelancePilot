
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

const TASK_STATUSES = ["TODO", "IN_PROGRESS", "COMPLETED"];
const TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH"];

const isValidUUID = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );

const isValidDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
};

type RouteContext = {
  params: Promise<{ id: string }>;
};

// =====================================================
// GET - RETRIEVE SINGLE TASK
// =====================================================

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
        { success: false, message: "Invalid task ID." },
        { status: 400 }
      );
    }

    if (!userId || !isValidUUID(userId)) {
      return NextResponse.json(
        { success: false, message: "A valid user ID is required." },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `SELECT
         t.*,
         p."title" AS "projectName"
       FROM "Task" t
       INNER JOIN "Project" p
         ON t."projectId" = p."id"
       WHERE t."id" = $1
         AND t."userId" = $2`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Task not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Task retrieved successfully.",
        task: result.rows[0],
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET SINGLE TASK ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to retrieve task." },
      { status: 500 }
    );
  }
}

// =====================================================
// PATCH - UPDATE TASK
// =====================================================

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;

    let body: Record<string, any>;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const { userId } = body;

    // Validate task ID
    if (!isValidUUID(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid task ID." },
        { status: 400 }
      );
    }

    // Validate user ID
    if (!userId || !isValidUUID(userId)) {
      return NextResponse.json(
        { success: false, message: "A valid user ID is required." },
        { status: 400 }
      );
    }

    // Check whether task exists and belongs to the user
    const existingTask = await pool.query(
      `SELECT "id"
       FROM "Task"
       WHERE "id" = $1
         AND "userId" = $2`,
      [id, userId]
    );

    if (existingTask.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Task not found." },
        { status: 404 }
      );
    }

    // Fields allowed to be updated
    const allowedFields = [
      "projectId",
      "title",
      "description",
      "status",
      "priority",
      "dueDate",
    ];

    const fields = allowedFields.filter((field) =>
      Object.prototype.hasOwnProperty.call(body, field)
    );

    if (fields.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "No task fields provided for update.",
        },
        { status: 400 }
      );
    }

    // Validate project ID
    if (fields.includes("projectId")) {
      if (
        typeof body.projectId !== "string" ||
        !isValidUUID(body.projectId)
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid project ID." },
          { status: 400 }
        );
      }

      const projectResult = await pool.query(
        `SELECT "id"
         FROM "Project"
         WHERE "id" = $1
           AND "userId" = $2`,
        [body.projectId, userId]
      );

      if (projectResult.rows.length === 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Project not found or does not belong to this user.",
          },
          { status: 404 }
        );
      }
    }

    // Validate title
    if (fields.includes("title")) {
      if (
        typeof body.title !== "string" ||
        !body.title.trim() ||
        body.title.trim().length > 200
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Task title must be between 1 and 200 characters.",
          },
          { status: 400 }
        );
      }
    }

    // Validate description
    if (
      fields.includes("description") &&
      body.description !== null &&
      typeof body.description !== "string"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Description must be a string or null.",
        },
        { status: 400 }
      );
    }

    // Validate status
    if (
      fields.includes("status") &&
      !TASK_STATUSES.includes(body.status)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid task status.",
          allowedStatuses: TASK_STATUSES,
        },
        { status: 400 }
      );
    }

    // Validate priority
    if (
      fields.includes("priority") &&
      !TASK_PRIORITIES.includes(body.priority)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid task priority.",
          allowedPriorities: TASK_PRIORITIES,
        },
        { status: 400 }
      );
    }

    // Validate due date
    if (
      fields.includes("dueDate") &&
      body.dueDate !== null &&
      (
        typeof body.dueDate !== "string" ||
        !isValidDate(body.dueDate)
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Due date must be a valid date in YYYY-MM-DD format.",
        },
        { status: 400 }
      );
    }

    // Build parameterized UPDATE query
    const values: any[] = [];
    const updates: string[] = [];

    for (const field of fields) {
      let value = body[field];

      if (field === "title") {
        value = value.trim();
      }

      values.push(value);
      const position = values.length;

      // Apply explicit PostgreSQL type casts
      switch (field) {
        case "projectId":
          updates.push(`"projectId" = $${position}::uuid`);
          break;

        case "status":
          updates.push(`"status" = $${position}::"TaskStatus"`);
          break;

        case "priority":
          updates.push(`"priority" = $${position}::"TaskPriority"`);
          break;

        case "dueDate":
          updates.push(`"dueDate" = $${position}::date`);
          break;

        default:
          updates.push(`"${field}" = $${position}`);
      }
    }

    // Automatically manage completion timestamp
    if (fields.includes("status")) {
      const statusPosition = fields.indexOf("status") + 1;

      updates.push(
        `"completedAt" = CASE
          WHEN $${statusPosition}::"TaskStatus" = 'COMPLETED'::"TaskStatus"
          THEN COALESCE("completedAt", CURRENT_TIMESTAMP)
          ELSE NULL
        END`
      );
    }

    // Add task ID and user ID to query parameters
    values.push(id);
    const idPosition = values.length;

    values.push(userId);
    const userPosition = values.length;

    // Execute UPDATE
    const query = `
      UPDATE "Task"
      SET ${updates.join(", ")}
      WHERE "id" = $${idPosition}::uuid
        AND "userId" = $${userPosition}::uuid
      RETURNING *
    `;

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Task not found or could not be updated.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Task updated successfully.",
        task: result.rows[0],
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("UPDATE TASK ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update task.",
      },
      { status: 500 }
    );
  }
}

// =====================================================
// DELETE - DELETE TASK
// =====================================================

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
        { success: false, message: "Invalid task ID." },
        { status: 400 }
      );
    }

    if (!userId || !isValidUUID(userId)) {
      return NextResponse.json(
        { success: false, message: "A valid user ID is required." },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `DELETE FROM "Task"
       WHERE "id" = $1
         AND "userId" = $2
       RETURNING *`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Task not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Task deleted successfully.",
        task: result.rows[0],
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("DELETE TASK ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to delete task.",
      },
      { status: 500 }
    );
  }
}
