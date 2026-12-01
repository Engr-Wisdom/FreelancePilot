
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

// CREATE CLIENT
export async function POST(request: NextRequest) {
  try {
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

    if (!userId || !name || !name.trim()) {
      return NextResponse.json(
        { success: false, message: "User ID and client name are required." },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `INSERT INTO "Client"
        ("userId", "name", "email", "phone", "company", "address", "notes")
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        userId,
        name.trim(),
        email || null,
        phone || null,
        company || null,
        address || null,
        notes || null,
      ]
    );

    return NextResponse.json(
      {
        success: true,
        message: "Client created successfully.",
        client: result.rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create client error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to create client." },
      { status: 500 }
    );
  }
}

// GET ALL CLIENTS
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
      `SELECT *
       FROM "Client"
       WHERE "userId" = $1
       ORDER BY "createdAt" DESC`,
      [userId]
    );

    return NextResponse.json({
      success: true,
      count: result.rowCount,
      clients: result.rows,
    });
  } catch (error) {
    console.error("Get clients error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to retrieve clients." },
      { status: 500 }
    );
  }
}
