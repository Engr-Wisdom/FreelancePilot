
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

// CREATE PROJECT
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const {
      userId,
      clientId,
      title,
      description,
      status,
      budget,
      currency,
      startDate,
      dueDate,
    } = body;

    if (!userId || typeof title !== "string" || !title.trim()) {
      return NextResponse.json(
        {
          success: false,
          message: "User ID and project title are required.",
        },
        { status: 400 }
      );
    }

    // Verify client ownership if a client is provided
    if (clientId) {
      const client = await pool.query(
        `SELECT "id" FROM "Client"
         WHERE "id" = $1 AND "userId" = $2`,
        [clientId, userId]
      );

      if (client.rows.length === 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Client not found or does not belong to this user.",
          },
          { status: 404 }
        );
      }
    }

    const result = await pool.query(
      `INSERT INTO "Project"
        ("userId", "clientId", "title", "description",
         "status", "budget", "currency", "startDate", "dueDate")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        userId,
        clientId || null,
        title.trim(),
        description || null,
        status || "OPEN",
        budget ?? null,
        currency || "USD",
        startDate || null,
        dueDate || null,
      ]
    );

    return NextResponse.json(
      {
        success: true,
        message: "Project created successfully.",
        project: result.rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create project error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to create project." },
      { status: 500 }
    );
  }
}

// GET ALL PROJECTS
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get("userId");

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "User ID is required." },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `SELECT
         p.*,
         c."name" AS "clientName",
         c."company" AS "clientCompany"
       FROM "Project" p
       LEFT JOIN "Client" c ON p."clientId" = c."id"
       WHERE p."userId" = $1
       ORDER BY p."createdAt" DESC`,
      [userId]
    );

    return NextResponse.json({
      success: true,
      count: result.rowCount,
      projects: result.rows,
    });
  } catch (error) {
    console.error("Get projects error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to retrieve projects." },
      { status: 500 }
    );
  }
}
