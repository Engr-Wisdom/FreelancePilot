import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { recomputeInvoiceStatus } from "@/lib/invoice-status";

const allowedStatuses = ["PENDING", "COMPLETED", "FAILED", "REFUNDED"];

// CREATE PAYMENT
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const {
      freelancerId,
      invoiceId,
      amount,
      currency,
      status,
      paymentMethod,
      transactionReference,
      paidAt,
    } = body;

    if (!freelancerId || !invoiceId) {
      return NextResponse.json(
        {
          success: false,
          message: "Freelancer ID and invoice ID are required.",
        },
        { status: 400 }
      );
    }

    const paymentAmount = Number(amount);
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      return NextResponse.json(
        { success: false, message: "Amount must be a positive number." },
        { status: 400 }
      );
    }

    const paymentStatus = status || "PENDING";
    if (!allowedStatuses.includes(paymentStatus)) {
      return NextResponse.json(
        { success: false, message: "Invalid payment status." },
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

    // Verify invoice ownership + get total/currency
    const invoice = await pool.query(
      `SELECT "id", "totalAmount", "currency"
       FROM "Invoice"
       WHERE "id" = $1 AND "userId" = $2`,
      [invoiceId, freelancerId]
    );

    if (invoice.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Invoice not found or does not belong to this freelancer.",
        },
        { status: 404 }
      );
    }

    const invoiceTotal = Number(invoice.rows[0].totalAmount);

    // Remaining balance check (only COMPLETED payments consume balance)
    const paidResult = await pool.query(
      `SELECT COALESCE(SUM("amount"), 0)::numeric AS "paid"
       FROM "Payment"
       WHERE "invoiceId" = $1 AND "status" = 'COMPLETED'`,
      [invoiceId]
    );
    const paidSoFar = Number(paidResult.rows[0].paid);
    const remaining = invoiceTotal - paidSoFar;

    if (paymentStatus === "COMPLETED" && paymentAmount > remaining + 0.01) {
      return NextResponse.json(
        {
          success: false,
          message: `Payment exceeds remaining balance. Remaining: ${remaining.toFixed(
            2
          )}.`,
        },
        { status: 400 }
      );
    }

    // INSERT + recompute in a transaction
    const client = await pool.connect();
    let insertedPayment;
    try {
      await client.query("BEGIN");

      const result = await client.query(
        `INSERT INTO "Payment" (
          "invoiceId",
          "amount",
          "currency",
          "status",
          "paymentMethod",
          "transactionReference",
          "paidAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *`,
        [
          invoiceId,
          paymentAmount,
          (currency || invoice.rows[0].currency || "USD").toUpperCase(),
          paymentStatus,
          paymentMethod || null,
          transactionReference || null,
          paidAt || (paymentStatus === "COMPLETED" ? new Date() : null),
        ]
      );

      insertedPayment = result.rows[0];
      await recomputeInvoiceStatus(client, invoiceId);

      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK");
      throw txErr;
    } finally {
      client.release();
    }

    return NextResponse.json(
      {
        success: true,
        message: "Payment created successfully.",
        payment: insertedPayment,
      },
      { status: 201 }
    );
  } catch (error) {
    const dbError = error as {
      message?: string;
      code?: string;
      detail?: string;
    };

    console.error("CREATE PAYMENT ERROR:", dbError);

    if (dbError.code === "23514") {
      return NextResponse.json(
        { success: false, message: "Amount must be greater than zero." },
        { status: 400 }
      );
    }
    if (dbError.code === "23503") {
      return NextResponse.json(
        { success: false, message: "Referenced invoice does not exist." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create payment.",
        error:
          process.env.NODE_ENV === "development"
            ? dbError.message
            : undefined,
        code:
          process.env.NODE_ENV === "development"
            ? dbError.code
            : undefined,
      },
      { status: 500 }
    );
  }
}

// GET ALL PAYMENTS
export async function GET(request: NextRequest) {
  try {
    const freelancerId = request.nextUrl.searchParams.get("freelancerId");
    const invoiceId = request.nextUrl.searchParams.get("invoiceId");
    const status = request.nextUrl.searchParams.get("status");

    if (!freelancerId) {
      return NextResponse.json(
        { success: false, message: "Freelancer ID is required." },
        { status: 400 }
      );
    }

    if (status && !allowedStatuses.includes(status)) {
      return NextResponse.json(
        { success: false, message: "Invalid payment status filter." },
        { status: 400 }
      );
    }

    const conditions = [`i."userId" = $1`];
    const params: unknown[] = [freelancerId];

    if (invoiceId) {
      params.push(invoiceId);
      conditions.push(`p."invoiceId" = $${params.length}`);
    }
    if (status) {
      params.push(status);
      conditions.push(`p."status" = $${params.length}`);
    }

    const result = await pool.query(
      `SELECT
        p.*,
        i."invoiceNumber" AS "invoiceNumber",
        i."title" AS "invoiceTitle",
        c."name" AS "clientName",
        c."company" AS "clientCompany"
       FROM "Payment" p
       INNER JOIN "Invoice" i ON p."invoiceId" = i."id"
       INNER JOIN "Client" c ON i."clientId" = c."id"
       WHERE ${conditions.join(" AND ")}
       ORDER BY p."createdAt" DESC`,
      params
    );

    return NextResponse.json({
      success: true,
      count: result.rowCount,
      payments: result.rows,
    });
  } catch (error) {
    console.error("Get payments error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to retrieve payments." },
      { status: 500 }
    );
  }
}