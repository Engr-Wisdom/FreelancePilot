import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { recomputeInvoiceStatus } from "@/lib/invoice-status";

type RouteContext = { params: Promise<{ id: string }> };

const allowedStatuses = ["PENDING", "COMPLETED", "FAILED", "REFUNDED"];

// GET SINGLE PAYMENT
export async function GET(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    const freelancerId = request.nextUrl.searchParams.get("freelancerId");

    if (!freelancerId) {
      return NextResponse.json(
        { success: false, message: "Freelancer ID is required." },
        { status: 400 }
      );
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
       WHERE p."id" = $1 AND i."userId" = $2`,
      [id, freelancerId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Payment not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, payment: result.rows[0] });
  } catch (error) {
    console.error("Get payment error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to retrieve payment." },
      { status: 500 }
    );
  }
}

// UPDATE PAYMENT
export async function PUT(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    const body = await request.json();

    const {
      freelancerId,
      amount,
      status,
      paymentMethod,
      transactionReference,
      paidAt,
    } = body;

    if (!freelancerId) {
      return NextResponse.json(
        { success: false, message: "Freelancer ID is required." },
        { status: 400 }
      );
    }

    const existing = await pool.query(
      `SELECT p.*, i."userId" AS "ownerId", i."totalAmount" AS "invoiceTotal"
       FROM "Payment" p
       INNER JOIN "Invoice" i ON p."invoiceId" = i."id"
       WHERE p."id" = $1`,
      [id]
    );

    if (existing.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Payment not found." },
        { status: 404 }
      );
    }

    if (existing.rows[0].ownerId !== freelancerId) {
      return NextResponse.json(
        { success: false, message: "Payment not found." },
        { status: 404 }
      );
    }

    // Local SQL param array — named sqlParams to avoid shadowing route `params`
    const updates: string[] = [];
    const sqlParams: unknown[] = [];

    if (amount !== undefined) {
      const newAmount = Number(amount);
      if (!Number.isFinite(newAmount) || newAmount <= 0) {
        return NextResponse.json(
          { success: false, message: "Amount must be a positive number." },
          { status: 400 }
        );
      }
      sqlParams.push(newAmount);
      updates.push(`"amount" = $${sqlParams.length}`);
    }

    if (status !== undefined) {
      if (!allowedStatuses.includes(status)) {
        return NextResponse.json(
          { success: false, message: "Invalid payment status." },
          { status: 400 }
        );
      }
      sqlParams.push(status);
      updates.push(`"status" = $${sqlParams.length}`);
    }

    if (paymentMethod !== undefined) {
      sqlParams.push(paymentMethod || null);
      updates.push(`"paymentMethod" = $${sqlParams.length}`);
    }

    if (transactionReference !== undefined) {
      sqlParams.push(transactionReference || null);
      updates.push(`"transactionReference" = $${sqlParams.length}`);
    }

    if (paidAt !== undefined) {
      sqlParams.push(paidAt || null);
      updates.push(`"paidAt" = $${sqlParams.length}`);
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { success: false, message: "No updatable fields provided." },
        { status: 400 }
      );
    }

    const finalStatus =
      status !== undefined ? status : existing.rows[0].status;
    const finalAmount =
      amount !== undefined ? Number(amount) : Number(existing.rows[0].amount);

    if (finalStatus === "COMPLETED") {
      const paidResult = await pool.query(
        `SELECT COALESCE(SUM("amount"), 0)::numeric AS "paid"
         FROM "Payment"
         WHERE "invoiceId" = $1
           AND "status" = 'COMPLETED'
           AND "id" <> $2`,
        [existing.rows[0].invoiceId, id]
      );
      const paidOthers = Number(paidResult.rows[0].paid);
      const total = Number(existing.rows[0].invoiceTotal);
      const remaining = total - paidOthers;

      if (finalAmount > remaining + 0.01) {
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
    }

    if (
      status === "COMPLETED" &&
      paidAt === undefined &&
      !existing.rows[0].paidAt
    ) {
      sqlParams.push(new Date());
      updates.push(`"paidAt" = $${sqlParams.length}`);
    }

    sqlParams.push(id);
    const updateSql = `UPDATE "Payment" SET ${updates.join(
      ", "
    )}, "updatedAt" = NOW() WHERE "id" = $${sqlParams.length} RETURNING *`;

    const client = await pool.connect();
    let updatedPayment;
    try {
      await client.query("BEGIN");
      const result = await client.query(updateSql, sqlParams);
      updatedPayment = result.rows[0];
      await recomputeInvoiceStatus(client, existing.rows[0].invoiceId);
      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK");
      throw txErr;
    } finally {
      client.release();
    }

    return NextResponse.json({
      success: true,
      message: "Payment updated successfully.",
      payment: updatedPayment,
    });
  } catch (error) {
    console.error("Update payment error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to update payment." },
      { status: 500 }
    );
  }
}

// DELETE PAYMENT
export async function DELETE(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const freelancerId = request.nextUrl.searchParams.get("freelancerId");

    if (!freelancerId) {
      return NextResponse.json(
        { success: false, message: "Freelancer ID is required." },
        { status: 400 }
      );
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const result = await client.query(
        `DELETE FROM "Payment" p
         USING "Invoice" i
         WHERE p."id" = $1
           AND p."invoiceId" = i."id"
           AND i."userId" = $2
         RETURNING p."invoiceId" AS "invoiceId"`,
        [id, freelancerId]
      );

      if (result.rows.length === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { success: false, message: "Payment not found." },
          { status: 404 }
        );
      }

      await recomputeInvoiceStatus(client, result.rows[0].invoiceId);
      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK");
      throw txErr;
    } finally {
      client.release();
    }

    return NextResponse.json({
      success: true,
      message: "Payment deleted successfully.",
    });
  } catch (error) {
    console.error("Delete payment error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to delete payment." },
      { status: 500 }
    );
  }
}