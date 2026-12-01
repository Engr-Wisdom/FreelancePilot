
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUUID(value: string) {
  return UUID_REGEX.test(value);
}

// DASHBOARD ANALYTICS
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");

    // VALIDATE USER ID
    if (!userId || !isValidUUID(userId)) {
      return NextResponse.json(
        {
          success: false,
          message: "A valid userId is required.",
        },
        { status: 400 }
      );
    }

    // HELPER FUNCTION: GET TABLE COUNT
    const getCount = async (table: string) => {
      const result = await pool.query(
        `
        SELECT COUNT(*)::int AS total
        FROM "${table}"
        WHERE "userId" = $1::uuid
        `,
        [userId]
      );

      return result.rows[0].total;
    };

    // GET TOTAL PAYMENTS
    // PAYMENTS ARE LINKED TO USERS THROUGH INVOICES
    const getPaymentCount = async () => {
      const result = await pool.query(
        `
        SELECT COUNT(p."id")::int AS total
        FROM "Payment" p
        INNER JOIN "Invoice" i
          ON p."invoiceId" = i."id"
        WHERE i."userId" = $1::uuid
        `,
        [userId]
      );

      return result.rows[0].total;
    };

    // GET TASK STATUS BREAKDOWN
    const getTaskStatistics = async () => {
      const result = await pool.query(
        `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (
            WHERE "status" = 'TODO'
          )::int AS pending,
          COUNT(*) FILTER (
            WHERE "status" = 'IN_PROGRESS'
          )::int AS in_progress,
          COUNT(*) FILTER (
            WHERE "status" = 'COMPLETED'
          )::int AS completed
        FROM "Task"
        WHERE "userId" = $1::uuid
        `,
        [userId]
      );

      return result.rows[0];
    };

    // GET UNREAD NOTIFICATIONS
    const getUnreadNotifications = async () => {
      const result = await pool.query(
        `
        SELECT COUNT(*)::int AS total
        FROM "Notification"
        WHERE "userId" = $1::uuid
          AND "isRead" = false
        `,
        [userId]
      );

      return result.rows[0].total;
    };

    // GET RECENT ACTIVITIES
    const getRecentActivities = async () => {
      const result = await pool.query(
        `
        SELECT *
        FROM (
          SELECT
            "id",
            'CLIENT' AS "activityType",
            COALESCE(
              to_jsonb(c)->>'name',
              'New client added'
            ) AS "description",
            "createdAt"
          FROM "Client" c
          WHERE "userId" = $1::uuid

          UNION ALL

          SELECT
            "id",
            'PROJECT',
            COALESCE(
              to_jsonb(p)->>'title',
              'New project created'
            ),
            "createdAt"
          FROM "Project" p
          WHERE "userId" = $1::uuid

          UNION ALL

          SELECT
            "id",
            'PROPOSAL',
            COALESCE(
              to_jsonb(p)->>'title',
              'New proposal created'
            ),
            "createdAt"
          FROM "Proposal" p
          WHERE "userId" = $1::uuid

          UNION ALL

          SELECT
            "id",
            'INVOICE',
            COALESCE(
              to_jsonb(i)->>'invoiceNumber',
              'New invoice created'
            ),
            "createdAt"
          FROM "Invoice" i
          WHERE "userId" = $1::uuid

          UNION ALL

          SELECT
            "id",
            'TASK',
            COALESCE(
              to_jsonb(t)->>'title',
              'New task created'
            ),
            "createdAt"
          FROM "Task" t
          WHERE "userId" = $1::uuid

          UNION ALL

          SELECT
            "id",
            'NOTIFICATION',
            COALESCE(
              to_jsonb(n)->>'title',
              'New notification'
            ),
            "createdAt"
          FROM "Notification" n
          WHERE "userId" = $1::uuid
        ) AS activities
        ORDER BY "createdAt" DESC
        LIMIT 10
        `,
        [userId]
      );

      return result.rows;
    };

    // FETCH DASHBOARD DATA
    const [
      totalClients,
      totalProjects,
      totalProposals,
      totalInvoices,
      totalPayments,
      taskStatistics,
      unreadNotifications,
      recentActivities,
    ] = await Promise.all([
      getCount("Client"),
      getCount("Project"),
      getCount("Proposal"),
      getCount("Invoice"),
      getPaymentCount(),
      getTaskStatistics(),
      getUnreadNotifications(),
      getRecentActivities(),
    ]);

    // RETURN DASHBOARD ANALYTICS
    return NextResponse.json(
      {
        success: true,
        message: "Dashboard analytics retrieved successfully.",

        dashboard: {
          overview: {
            totalClients,
            totalProjects,
            totalProposals,
            totalInvoices,
            totalPayments,
          },

          tasks: {
            total: taskStatistics.total,
            pending: taskStatistics.pending,
            inProgress: taskStatistics.in_progress,
            completed: taskStatistics.completed,
          },

          notifications: {
            unread: unreadNotifications,
          },

          recentActivities,
        },
      },
      { status: 200 }
    );

  } catch (error: any) {
    console.error("Dashboard analytics error:", error);

    if (error.code === "22P02") {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid userId.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve dashboard analytics.",
      },
      { status: 500 }
    );
  }
}
