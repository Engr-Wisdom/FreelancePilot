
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

// =====================================================
// POST - CREATE TASK
// =====================================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const {
      userId,
      projectId,
      title,
      description = null,
      status = "TODO",
      priority = "MEDIUM",
      dueDate = null,
    } = body;

    // Validate required fields
    if (!userId || !projectId || !title) {
      return NextResponse.json(
        {
          success: false,
          message: "User ID, project ID, and task title are required.",
        },
        { status: 400 }
      );
    }

    // Validate UUIDs
    if (!isValidUUID(userId) || !isValidUUID(projectId)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid user ID or project ID.",
        },
        { status: 400 }
      );
    }

    // Validate title
    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.trim().length > 200
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Task title must be between 1 and 200 characters.",
        },
        { status: 400 }
      );
    }

    // Validate description
    if (
      description !== null &&
      typeof description !== "string"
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
    if (!TASK_STATUSES.includes(status)) {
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
    if (!TASK_PRIORITIES.includes(priority)) {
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
      dueDate !== null &&
      (typeof dueDate !== "string" || !isValidDate(dueDate))
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Due date must be a valid date in YYYY-MM-DD format.",
        },
        { status: 400 }
      );
    }

    // Verify that the project belongs to the user
    const projectResult = await pool.query(
      `SELECT "id"
       FROM "Project"
       WHERE "id" = $1 AND "userId" = $2`,
      [projectId, userId]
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

    // Create task
    
    const result = await pool.query(
    `INSERT INTO "Task"
    (
        "userId",
        "projectId",
        "title",
        "description",
        "status",
        "priority",
        "dueDate",
        "completedAt"
    )
    VALUES (
        $1,
        $2,
        $3,
        $4,
        $5::"TaskStatus",
        $6::"TaskPriority",
        $7,
        CASE
        WHEN $5::"TaskStatus" = 'COMPLETED'::"TaskStatus"
        THEN CURRENT_TIMESTAMP
        ELSE NULL
        END
    )
    RETURNING *`,
    [
        userId,
        projectId,
        title.trim(),
        description,
        status,
        priority,
        dueDate,
    ]
    );

    return NextResponse.json(
      {
        success: true,
        message: "Task created successfully.",
        task: result.rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("CREATE TASK ERROR:", error);
    console.error("ERROR DETAILS:", JSON.stringify(error, Object.getOwnPropertyNames(error)));

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create task.",
      },
      { status: 500 }
    );
  }
}

// =====================================================
// GET - RETRIEVE ALL TASKS
// =====================================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    const userId = searchParams.get("userId");
    const projectId = searchParams.get("projectId");
    const status = searchParams.get("status");
    const priority = searchParams.get("priority");

    // User ID is required
    if (!userId) {
      return NextResponse.json(
        {
          success: false,
          message: "User ID is required.",
        },
        { status: 400 }
      );
    }

    if (!isValidUUID(userId)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid user ID.",
        },
        { status: 400 }
      );
    }

    // Validate optional filters
    if (projectId && !isValidUUID(projectId)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid project ID.",
        },
        { status: 400 }
      );
    }

    if (status && !TASK_STATUSES.includes(status)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid task status.",
          allowedStatuses: TASK_STATUSES,
        },
        { status: 400 }
      );
    }

    if (priority && !TASK_PRIORITIES.includes(priority)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid task priority.",
          allowedPriorities: TASK_PRIORITIES,
        },
        { status: 400 }
      );
    }

    
    let query = `
    SELECT
        t.*,
        p."title" AS "projectName"
    FROM "Task" t
    INNER JOIN "Project" p
        ON t."projectId" = p."id"
    WHERE t."userId" = $1
    `;


    const values: (string | null)[] = [userId];

    if (projectId) {
      values.push(projectId);
      query += ` AND t."projectId" = $${values.length}`;
    }

    if (status) {
      values.push(status);
      query += ` AND t."status" = $${values.length}`;
    }

    if (priority) {
      values.push(priority);
      query += ` AND t."priority" = $${values.length}`;
    }

    query += `
      ORDER BY
        t."dueDate" ASC NULLS LAST,
        t."createdAt" DESC
    `;

    const result = await pool.query(query, values);

    return NextResponse.json(
      {
        success: true,
        message: "Tasks retrieved successfully.",
        count: result.rows.length,
        tasks: result.rows,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET TASKS ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve tasks.",
      },
      { status: 500 }
    );
  }
}