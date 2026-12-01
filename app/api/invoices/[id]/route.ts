import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const allowedStatuses = [
  "DRAFT",
  "SENT",
  "PARTIALLY_PAID",
  "PAID",
  "OVERDUE",
  "CANCELLED",
];

function isValidDate(value: unknown): boolean {
  if (value === undefined || value === null || value === "") {
    return true;
  }

  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function isValidAmount(value: unknown): boolean {
  if (value === undefined || value === null || value === "") {
    return false;
  }

  const amount = Number(value);

  return Number.isFinite(amount) && amount >= 0;
}

// GET SINGLE INVOICE
export async function GET(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;

    const freelancerId =
      request.nextUrl.searchParams.get("freelancerId");

    if (!freelancerId) {
      return NextResponse.json(
        {
          success: false,
          message: "Freelancer ID is required.",
        },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `SELECT
        i.*,
        c."name" AS "clientName",
        c."company" AS "clientCompany",
        p."title" AS "projectTitle"
       FROM "Invoice" i
       INNER JOIN "Client" c
         ON i."clientId" = c."id"
       LEFT JOIN "Project" p
         ON i."projectId" = p."id"
       WHERE i."id" = $1
         AND i."userId" = $2`,
      [id, freelancerId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Invoice not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      invoice: result.rows[0],
    });
  } catch (error) {
    console.error("Get invoice error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve invoice.",
      },
      { status: 500 }
    );
  }
}

// UPDATE INVOICE
export async function PUT(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const {
      freelancerId,
      invoiceNumber,
      clientId,
      projectId,
      status,
      issueDate,
      dueDate,
      subtotal,
      taxAmount,
      total,
      currency,
      notes,
      title,          // new — your Invoice table requires title
      description,    // new — replaces notes; matches your DB column
    } = body;

    if (!freelancerId) {
      return NextResponse.json(
        {
          success: false,
          message: "Freelancer ID is required.",
        },
        { status: 400 }
      );
    }

    if (
      !clientId ||
      typeof invoiceNumber !== "string" ||
      !invoiceNumber.trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invoice number and client ID are required.",
        },
        { status: 400 }
      );
    }

    if (
      !title ||
      typeof title !== "string" ||
      !title.trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invoice title is required.",
        },
        { status: 400 }
      );
    }

    if (!isValidAmount(subtotal)) {
      return NextResponse.json(
        {
          success: false,
          message: "Subtotal must be a valid non-negative number.",
        },
        { status: 400 }
      );
    }

    const invoiceSubtotal = Number(subtotal);

    const invoiceTax =
      taxAmount === undefined || taxAmount === null || taxAmount === ""
        ? 0
        : Number(taxAmount);

    if (!Number.isFinite(invoiceTax) || invoiceTax < 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Tax amount must be a valid non-negative number.",
        },
        { status: 400 }
      );
    }

    const invoiceTotal =
      total === undefined || total === null || total === ""
        ? invoiceSubtotal + invoiceTax
        : Number(total);

    if (
      !Number.isFinite(invoiceTotal) ||
      invoiceTotal < 0 ||
      Math.abs(invoiceTotal - (invoiceSubtotal + invoiceTax)) > 0.01
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invoice total must equal subtotal plus tax amount.",
        },
        { status: 400 }
      );
    }

    const invoiceStatus = status || "DRAFT";

    if (!allowedStatuses.includes(invoiceStatus)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid invoice status.",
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

    if (!isValidDate(issueDate) || !isValidDate(dueDate)) {
      return NextResponse.json(
        {
          success: false,
          message: "Issue date or due date is invalid.",
        },
        { status: 400 }
      );
    }

    if (dueDate && issueDate && new Date(dueDate) < new Date(issueDate)) {
      return NextResponse.json(
        {
          success: false,
          message: "Due date cannot be earlier than issue date.",
        },
        { status: 400 }
      );
    }

    // VERIFY CLIENT OWNERSHIP
    const client = await pool.query(
      `SELECT "id"
       FROM "Client"
       WHERE "id" = $1 AND "userId" = $2`,
      [clientId, freelancerId]
    );

    if (client.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Client not found or does not belong to this freelancer.",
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
        [projectId, freelancerId]
      );

      if (project.rows.length === 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Project not found or does not belong to this freelancer.",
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

    // UPDATE INVOICE
    //
    // Column mapping fixes vs. the original:
    //   "total"       -> "totalAmount"
    //   "notes"       -> "description"
    //   "freelancerId"-> "userId"  (both in SET and WHERE)
    // Added required "title" column, dropped the non-existent "notes"
    // column, and re-numbered $ placeholders accordingly.
    const result = await pool.query(
      `UPDATE "Invoice"
       SET
         "invoiceNumber" = $1,
         "title" = $2,
         "status" = $3,
         "issueDate" = $4,
         "dueDate" = $5,
         "subtotal" = $6,
         "taxAmount" = $7,
         "totalAmount" = $8,
         "currency" = $9,
         "description" = $10,
         "clientId" = $11,
         "projectId" = $12,
         "updatedAt" = NOW()
       WHERE "id" = $13
         AND "userId" = $14
       RETURNING *`,
      [
        invoiceNumber.trim(),
        title.trim(),
        invoiceStatus,
        issueDate || new Date().toISOString(),
        dueDate || null,
        invoiceSubtotal,
        invoiceTax,
        invoiceTotal,
        (currency || "USD").toUpperCase(),
        description || notes || null,
        clientId,
        projectId || null,
        id,
        freelancerId,
      ]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Invoice not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Invoice updated successfully.",
      invoice: result.rows[0],
    });
  } catch (error) {
    console.error("Update invoice error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update invoice.",
      },
      { status: 500 }
    );
  }
}

// DELETE INVOICE
export async function DELETE(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;

    const freelancerId =
      request.nextUrl.searchParams.get("freelancerId");

    if (!freelancerId) {
      return NextResponse.json(
        {
          success: false,
          message: "Freelancer ID is required.",
        },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `DELETE FROM "Invoice"
       WHERE "id" = $1
         AND "userId" = $2
       RETURNING *`,
      [id, freelancerId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Invoice not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Invoice deleted successfully.",
    });
  } catch (error) {
    console.error("Delete invoice error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to delete invoice.",
      },
      { status: 500 }
    );
  }
}