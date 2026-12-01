import type { Pool, PoolClient } from "pg";

export async function recomputeInvoiceStatus(
  db: Pool | PoolClient,
  invoiceId: string
): Promise<void> {
  const invoiceResult = await db.query(
    `SELECT "id", "totalAmount", "status", "paidAt"
     FROM "Invoice"
     WHERE "id" = $1`,
    [invoiceId]
  );

  if (invoiceResult.rows.length === 0) {
    return;
  }

  const invoice = invoiceResult.rows[0];
  const currentStatus: string = invoice.status;

  if (currentStatus === "CANCELLED") {
    return;
  }

  const sumResult = await db.query(
    `SELECT COALESCE(SUM("amount"), 0)::numeric AS "completed"
     FROM "Payment"
     WHERE "invoiceId" = $1 AND "status" = 'COMPLETED'`,
    [invoiceId]
  );

  const completed = Number(sumResult.rows[0].completed);
  const total = Number(invoice.totalAmount);

  let newStatus: string;
  let newPaidAt: Date | null = invoice.paidAt;

  if (completed <= 0) {
    newStatus =
      currentStatus === "PARTIALLY_PAID" || currentStatus === "PAID"
        ? "SENT"
        : currentStatus === "SENT"
        ? "SENT"
        : "DRAFT";
    newPaidAt = null;
  } else if (completed + 0.01 < total) {
    newStatus = "PARTIALLY_PAID";
    newPaidAt = null;
  } else {
    newStatus = "PAID";
    newPaidAt = invoice.paidAt ?? new Date();
  }

  if (newStatus === currentStatus && newPaidAt === invoice.paidAt) {
    return;
  }

  await db.query(
    `UPDATE "Invoice"
     SET "status" = $1,
         "paidAt" = $2,
         "updatedAt" = NOW()
     WHERE "id" = $3`,
    [newStatus, newPaidAt, invoiceId]
  );
}