
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET SINGLE CLIENT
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
      `SELECT *
       FROM "Client"
       WHERE "id" = $1 AND "userId" = $2`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Client not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      client: result.rows[0],
    });
  } catch (error) {
    console.error("Get client error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to retrieve client." },
      { status: 500 }
    );
  }
}

// UPDATE CLIENT

// UPDATE CLIENT
export async function PUT(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const {
      userId,
      name,
      email,
      phone,
      company,
      address,
      notes,
    } = body;

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "User ID is required." },
        { status: 400 }
      );
    }

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Client name and email are required.",
        },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `UPDATE "Client"
       SET
         "name" = $1,
         "email" = $2,
         "phone" = $3,
         "company" = $4,
         "address" = $5,
         "notes" = $6,
         "updatedAt" = NOW()
       WHERE "id" = $7
       AND "userId" = $8
       RETURNING *`,
      [
        name.trim(),
        email.trim(),
        phone ?? null,
        company ?? null,
        address ?? null,
        notes ?? null,
        id,
        userId,
      ]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Client not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Client updated successfully.",
      client: result.rows[0],
    });

  } catch (error) {
    console.error("Update client error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update client.",
      },
      { status: 500 }
    );
  }
}

// DELETE CLIENT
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
      `DELETE FROM "Client"
       WHERE "id" = $1 AND "userId" = $2
       RETURNING *`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Client not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Client deleted successfully.",
    });
  } catch (error) {
    console.error("Delete client error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to delete client." },
      { status: 500 }
    );
  }
}
