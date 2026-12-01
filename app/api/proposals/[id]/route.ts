
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const allowedStatuses = [
  "DRAFT",
  "SENT",
  "ACCEPTED",
  "REJECTED",
  "EXPIRED",
  "WITHDRAWN"
];

// GET SINGLE PROPOSAL
export async function GET(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const userId = request.nextUrl.searchParams.get("userId");

    if (!userId) {
      return NextResponse.json(
        {
          success: false,
          message: "User ID is required.",
        },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `SELECT
        p.*,
        c."name" AS "clientName",
        c."company" AS "clientCompany",
        pr."title" AS "projectTitle"
       FROM "Proposal" p
       INNER JOIN "Client" c ON p."clientId" = c."id"
       LEFT JOIN "Project" pr ON p."projectId" = pr."id"
       WHERE p."id" = $1 AND p."userId" = $2`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Proposal not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      proposal: result.rows[0],
    });
  } catch (error) {
    console.error("Get proposal error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve proposal.",
      },
      { status: 500 }
    );
  }
}

// UPDATE PROPOSAL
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
      projectId,
      title,
      description,
      amount,
      currency,
      status,
      validUntil,
    } = body;

    if (!userId) {
      return NextResponse.json(
        {
          success: false,
          message: "User ID is required.",
        },
        { status: 400 }
      );
    }

    if (
      !clientId ||
      typeof title !== "string" ||
      !title.trim() ||
      amount === undefined ||
      amount === null ||
      amount === ""
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Client ID, proposal title and amount are required.",
        },
        { status: 400 }
      );
    }

    const proposalAmount = Number(amount);

    if (!Number.isFinite(proposalAmount) || proposalAmount < 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Proposal amount must be a valid non-negative number.",
        },
        { status: 400 }
      );
    }

    const proposalStatus = status || "DRAFT";

    if (!allowedStatuses.includes(proposalStatus)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid proposal status.",
        },
        { status: 400 }
      );
    }

    if (currency && !/^[A-Za-z]{3}$/.test(currency)) {
      return NextResponse.json(
        {
          success: false,
          message: "Currency must be a valid three-letter code.",
        },
        { status: 400 }
      );
    }

    // VERIFY CLIENT OWNERSHIP
    const client = await pool.query(
      `SELECT "id"
       FROM "Client"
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

    // VERIFY PROJECT OWNERSHIP IF PROVIDED
    if (projectId) {
      const project = await pool.query(
        `SELECT "id", "clientId"
         FROM "Project"
         WHERE "id" = $1 AND "userId" = $2`,
        [projectId, userId]
      );

      if (project.rows.length === 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Project not found or does not belong to this user.",
          },
          { status: 404 }
        );
      }

      if (
        project.rows[0].clientId &&
        project.rows[0].clientId !== clientId
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "The selected project belongs to a different client.",
          },
          { status: 400 }
        );
      }
    }

    // UPDATE PROPOSAL
    
    const result = await pool.query(
      `UPDATE "Proposal"
      SET
        "clientId" = $1,
        "projectId" = $2,
        "title" = $3,
        "description" = $4,
        "amount" = $5,
        "currency" = $6,
        "status" = $7,
        "validUntil" = $8,
        "sentAt" = CASE
          WHEN $11::text = 'SENT'
          THEN COALESCE("sentAt", NOW())
          ELSE "sentAt"
        END,
        "respondedAt" = CASE
          WHEN $11::text IN ('ACCEPTED', 'REJECTED')
          THEN COALESCE("respondedAt", NOW())
          ELSE "respondedAt"
        END,
        "updatedAt" = NOW()
      WHERE "id" = $9 AND "userId" = $10
      RETURNING *`,
      [
        clientId,
        projectId || null,
        title.trim(),
        description || null,
        proposalAmount,
        (currency || "USD").toUpperCase(),
        proposalStatus,
        validUntil || null,
        id,
        userId,
        proposalStatus,
      ]
    );


    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Proposal not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Proposal updated successfully.",
      proposal: result.rows[0],
    });
  } catch (error) {
    console.error("Update proposal error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update proposal.",
      },
      { status: 500 }
    );
  }
}

// DELETE PROPOSAL
export async function DELETE(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const userId = request.nextUrl.searchParams.get("userId");

    if (!userId) {
      return NextResponse.json(
        {
          success: false,
          message: "User ID is required.",
        },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `DELETE FROM "Proposal"
       WHERE "id" = $1 AND "userId" = $2
       RETURNING *`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Proposal not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Proposal deleted successfully.",
    });
  } catch (error) {
    console.error("Delete proposal error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to delete proposal.",
      },
      { status: 500 }
    );
  }
}
