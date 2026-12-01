import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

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

export async function POST(request: NextRequest) {
  try {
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
      title,
      description,
    } = body;

    if (
      !freelancerId ||
      !invoiceNumber ||
      typeof invoiceNumber !== "string" ||
      !invoiceNumber.trim() ||
      !clientId
    ) {
      return NextResponse.json(
        { success: false, message: "Freelancer ID, invoice number and client ID are required." },
        { status: 400 }
      );
    }

    if (!title || typeof title !== "string" || !title.trim()) {
      return NextResponse.json(
        { success: false, message: "Invoice title is required." },
        { status: 400 }
      );
    }

    if (!isValidAmount(subtotal)) {
      return NextResponse.json(
        { success: false, message: "Subtotal must be a valid non-negative number." },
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
        { success: false, message: "Tax amount must be a valid non-negative number." },
        { status: 400 }
      );
    }

    const invoiceTotal =
      total === undefined || total === null || total === ""
        ? invoiceSubtotal + invoiceTax
        : Number(total);

    if (!Number.isFinite(invoiceTotal) || invoiceTotal < 0) {
      return NextResponse.json(
        { success: false, message: "Invoice total must be a valid non-negative number." },
        { status: 400 }
      );
    }

    if (Math.abs(invoiceTotal - (invoiceSubtotal + invoiceTax)) > 0.01) {
      return NextResponse.json(
        { success: false, message: "Invoice total must equal subtotal plus tax amount." },
        { status: 400 }
      );
    }

    const invoiceStatus = status || "DRAFT";
    if (!allowedStatuses.includes(invoiceStatus)) {
      return NextResponse.json(
        { success: false, message: "Invalid invoice status." },
        { status: 400 }
      );
    }

    if (currency && !/^[A-Za-z]{3}$/.test(currency)) {
      return NextResponse.json(
        { success: false, message: "Currency must be a valid three-letter code." },
        { status: 400 }
      );
    }

    if (!isValidDate(issueDate) || !isValidDate(dueDate)) {
      return NextResponse.json(
        { success: false, message: "Issue date or due date is invalid." },
        { status: 400 }
      );
    }

    if (dueDate && issueDate && new Date(dueDate) < new Date(issueDate)) {
      return NextResponse.json(
        { success: false, message: "Due date cannot be earlier than issue date." },
        { status: 400 }
      );
    }

    const client = await pool.query(
      `SELECT "id" FROM "Client" WHERE "id" = $1 AND "userId" = $2`,
      [clientId, freelancerId]
    );

    if (client.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Client not found or does not belong to this freelancer." },
        { status: 404 }
      );
    }

    if (projectId) {
      const project = await pool.query(
        `SELECT "id", "clientId" FROM "Project" WHERE "id" = $1 AND "userId" = $2`,
        [projectId, freelancerId]
      );

      if (project.rows.length === 0) {
        return NextResponse.json(
          { success: false, message: "Project not found or does not belong to this freelancer." },
          { status: 404 }
        );
      }

      if (project.rows[0].clientId && project.rows[0].clientId !== clientId) {
        return NextResponse.json(
          { success: false, message: "The selected project belongs to a different client." },
          { status: 400 }
        );
      }
    }

    const result = await pool.query(
      `INSERT INTO "Invoice" (
        "invoiceNumber", "title", "description", "status",
        "issueDate", "dueDate", "subtotal", "taxAmount",
        "totalAmount", "currency", "userId", "clientId", "projectId"
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      RETURNING *`,
      [
        invoiceNumber.trim(),
        title.trim(),
        description || null,
        invoiceStatus,
        issueDate || new Date().toISOString(),
        dueDate || null,
        invoiceSubtotal,
        invoiceTax,
        invoiceTotal,
        (currency || "USD").toUpperCase(),
        freelancerId,
        clientId,
        projectId || null,
      ]
    );

    return NextResponse.json(
      { success: true, message: "Invoice created successfully.", invoice: result.rows[0] },
      { status: 201 }
    );
  } catch (error) {
    const dbError = error as {
      message?: string; code?: string; detail?: string;
      constraint?: string; table?: string; column?: string;
    };

    console.error("CREATE INVOICE ERROR:", dbError);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create invoice.",
        error: process.env.NODE_ENV === "development" ? dbError.message : undefined,
        code: process.env.NODE_ENV === "development" ? dbError.code : undefined,
        detail: process.env.NODE_ENV === "development" ? dbError.detail : undefined,
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const freelancerId = request.nextUrl.searchParams.get("freelancerId");

    if (!freelancerId) {
      return NextResponse.json(
        { success: false, message: "Freelancer ID is required." },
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
       INNER JOIN "Client" c ON i."clientId" = c."id"
       LEFT JOIN "Project" p ON i."projectId" = p."id"
       WHERE i."userId" = $1
       ORDER BY i."createdAt" DESC`,
      [freelancerId]
    );

    return NextResponse.json({
      success: true,
      count: result.rowCount,
      invoices: result.rows,
    });
  } catch (error) {
    console.error("Get invoices error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to retrieve invoices." },
      { status: 500 }
    );
  }
}