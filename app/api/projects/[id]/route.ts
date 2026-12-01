
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET SINGLE PROJECT
export async function GET(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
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
       WHERE p."id" = $1 AND p."userId" = $2`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Project not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      project: result.rows[0],
    });
  } catch (error) {
    console.error("Get project error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to retrieve project." },
      { status: 500 }
    );
  }
}

// UPDATE PROJECT
export async function PUT(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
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

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "User ID is required." },
        { status: 400 }
      );
    }

    if (typeof title !== "string" || !title.trim()) {
      return NextResponse.json(
        { success: false, message: "Project title is required." },
        { status: 400 }
      );
    }

    if (clientId) {
      const client = await pool.query(
        `SELECT "id" FROM "Client"
         WHERE "id" = $1 AND "userId" = $2`,
        [clientId, userId]
      );

      if (client.rows.length === 0) {
        return NextResponse.json(
          { success: false, message: "Client not found." },
          { status: 404 }
        );
      }
    }

    const result = await pool.query(
      `UPDATE "Project"
       SET
         "clientId" = $1,
         "title" = $2,
         "description" = $3,
         "status" = $4,
         "budget" = $5,
         "currency" = $6,
         "startDate" = $7,
         "dueDate" = $8,
         "updatedAt" = NOW()
       WHERE "id" = $9 AND "userId" = $10
       RETURNING *`,
      [
        clientId || null,
        title.trim(),
        description || null,
        status || "OPEN",
        budget ?? null,
        currency || "USD",
        startDate || null,
        dueDate || null,
        id,
        userId,
      ]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Project not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Project updated successfully.",
      project: result.rows[0],
    });
  } catch (error) {
    console.error("Update project error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update project." },
      { status: 500 }
    );
  }
}

// DELETE PROJECT
export async function DELETE(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const userId = request.nextUrl.searchParams.get("userId");

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "User ID is required." },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `DELETE FROM "Project"
       WHERE "id" = $1 AND "userId" = $2
       RETURNING *`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Project not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Project deleted successfully.",
    });
  } catch (error) {
    console.error("Delete project error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to delete project." },
      { status: 500 }
    );
  }
}
