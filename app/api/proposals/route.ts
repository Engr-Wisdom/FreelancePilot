
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

const allowedStatuses = [
    "DRAFT",
    "SENT",
    "ACCEPTED",
    "REJECTED",
    "EXPIRED",
    "WITHDRAWN"
];

// CREATE PROPOSAL
export async function POST(request: NextRequest) {
  try {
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

    if (
      !userId ||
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
          message: "User ID, client ID, proposal title and amount are required.",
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

    // CREATE PROPOSAL
    const result = await pool.query(
      `INSERT INTO "Proposal" (
        "userId",
        "clientId",
        "projectId",
        "title",
        "description",
        "amount",
        "currency",
        "status",
        "validUntil",
        "sentAt",
        "respondedAt"
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9,
        CASE WHEN $10::text = 'SENT' THEN NOW() ELSE NULL END,
        CASE WHEN $10::text IN ('ACCEPTED', 'REJECTED')
            THEN NOW() ELSE NULL END
      )
      RETURNING *`,
      [
        userId,
        clientId,
        projectId || null,
        title.trim(),
        description || null,
        proposalAmount,
        (currency || "USD").toUpperCase(),
        proposalStatus,
        validUntil || null,
        proposalStatus,
      ]
    );


    return NextResponse.json(
      {
        success: true,
        message: "Proposal created successfully.",
        proposal: result.rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("CREATE PROPOSAL DATABASE ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create proposal.",
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
}
}

// GET ALL PROPOSALS
export async function GET(request: NextRequest) {
  try {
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
       WHERE p."userId" = $1
       ORDER BY p."createdAt" DESC`,
      [userId]
    );

    return NextResponse.json({
      success: true,
      count: result.rowCount,
      proposals: result.rows,
    });
  } catch (error) {
    console.error("Get proposals error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve proposals.",
      },
      { status: 500 }
    );
  }
}
