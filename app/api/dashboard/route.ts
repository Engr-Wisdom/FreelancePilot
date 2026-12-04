import { NextRequest, NextResponse, connection } from "next/server";
import pool from "@/lib/db";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUUID(value: string) {
  return UUID_REGEX.test(value);
}

export async function GET(request: NextRequest) {
  await connection();

  try {
    const searchParams = request.nextUrl.searchParams;
    const userId = searchParams.get("userId");

    if (!userId || !isValidUUID(userId)) {
      return NextResponse.json(
        { success: false, message: "A valid userId is required." },
        { status: 400 }
      );
    }

    // ---- helper: table count
    const getCount = async (table: string) => {
      const result = await pool.query(
        `SELECT COUNT(*)::int AS total FROM "${table}" WHERE "userId" = $1::uuid`,
        [userId]
      );
      return result.rows[0].total;
    };

    // ---- payment count
    const getPaymentCount = async () => {
      const result = await pool.query(
        `SELECT COUNT(p."id")::int AS total
         FROM "Payment" p
         INNER JOIN "Invoice" i ON p."invoiceId" = i."id"
         WHERE i."userId" = $1::uuid`,
        [userId]
      );
      return result.rows[0].total;
    };

    // ---- revenue + outstanding
    const getFinancials = async () => {
      const revenueResult = await pool.query(
        `SELECT COALESCE(SUM(p."amount"), 0)::numeric AS "totalRevenue"
         FROM "Payment" p
         INNER JOIN "Invoice" i ON p."invoiceId" = i."id"
         WHERE i."userId" = $1::uuid
           AND p."status" = 'COMPLETED'`,
        [userId]
      );
      const outstandingResult = await pool.query(
        `SELECT COALESCE(SUM("totalAmount"), 0)::numeric AS "outstanding"
         FROM "Invoice"
         WHERE "userId" = $1::uuid
           AND "status" NOT IN ('PAID', 'CANCELLED')`,
        [userId]
      );
      return {
        totalRevenue: Number(revenueResult.rows[0].totalRevenue),
        outstanding: Number(outstandingResult.rows[0].outstanding),
      };
    };

    // ---- monthly revenue trend (last 6 months)
    const getRevenueTrend = async () => {
      const result = await pool.query(
        `SELECT
           to_char(date_trunc('month', p."paidAt"), 'Mon YYYY') AS "month",
           date_trunc('month', p."paidAt") AS "monthStart",
           COALESCE(SUM(p."amount"), 0)::numeric AS "revenue"
         FROM "Payment" p
         INNER JOIN "Invoice" i ON p."invoiceId" = i."id"
         WHERE i."userId" = $1::uuid
           AND p."status" = 'COMPLETED'
           AND p."paidAt" IS NOT NULL
           AND p."paidAt" >= date_trunc('month', CURRENT_DATE) - interval '5 months'
         GROUP BY date_trunc('month', p."paidAt")
         ORDER BY "monthStart" ASC`,
        [userId]
      );
      return result.rows.map((r) => ({
        month: r.month,
        revenue: Number(r.revenue),
      }));
    };

    // ---- upcoming tasks (top 5)
    const getUpcomingTasks = async () => {
      const result = await pool.query(
        `SELECT t."id", t."title", t."status", t."priority", t."dueDate",
                p."title" AS "projectName"
         FROM "Task" t
         INNER JOIN "Project" p ON t."projectId" = p."id"
         WHERE t."userId" = $1::uuid
           AND t."status" != 'COMPLETED'
         ORDER BY
           CASE t."priority"
             WHEN 'HIGH' THEN 1
             WHEN 'MEDIUM' THEN 2
             WHEN 'LOW' THEN 3
             ELSE 4
           END,
           t."dueDate" ASC NULLS LAST
         LIMIT 5`,
        [userId]
      );
      return result.rows;
    };

    // ---- recent projects (top 5)
    const getRecentProjects = async () => {
      const result = await pool.query(
        `SELECT p."id", p."title", p."status", p."budget", p."currency",
                p."dueDate", c."name" AS "clientName"
         FROM "Project" p
         LEFT JOIN "Client" c ON p."clientId" = c."id"
         WHERE p."userId" = $1::uuid
         ORDER BY p."createdAt" DESC
         LIMIT 5`,
        [userId]
      );
      return result.rows;
    };

    // ---- task breakdown
    const getTaskStatistics = async () => {
      const result = await pool.query(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE "status" = 'TODO')::int AS pending,
           COUNT(*) FILTER (WHERE "status" = 'IN_PROGRESS')::int AS in_progress,
           COUNT(*) FILTER (WHERE "status" = 'COMPLETED')::int AS completed
         FROM "Task"
         WHERE "userId" = $1::uuid`,
        [userId]
      );
      return result.rows[0];
    };

    // ---- unread notifications
    const getUnreadNotifications = async () => {
      const result = await pool.query(
        `SELECT COUNT(*)::int AS total
         FROM "Notification"
         WHERE "userId" = $1::uuid AND "isRead" = false`,
        [userId]
      );
      return result.rows[0].total;
    };

    // ---- recent activities (merged from all tables)
    const getRecentActivities = async () => {
      const result = await pool.query(
        `SELECT * FROM (
          SELECT "id", 'CLIENT' AS "activityType",
                 COALESCE(to_jsonb(c)->>'name', 'New client added') AS "description",
                 "createdAt"
          FROM "Client" c WHERE "userId" = $1::uuid
          UNION ALL
          SELECT "id", 'PROJECT',
                 COALESCE(to_jsonb(p)->>'title', 'New project created'),
                 "createdAt"
          FROM "Project" p WHERE "userId" = $1::uuid
          UNION ALL
          SELECT "id", 'PROPOSAL',
                 COALESCE(to_jsonb(p)->>'title', 'New proposal created'),
                 "createdAt"
          FROM "Proposal" p WHERE "userId" = $1::uuid
          UNION ALL
          SELECT "id", 'INVOICE',
                 COALESCE(to_jsonb(i)->>'invoiceNumber', 'New invoice created'),
                 "createdAt"
          FROM "Invoice" i WHERE "userId" = $1::uuid
          UNION ALL
          SELECT "id", 'TASK',
                 COALESCE(to_jsonb(t)->>'title', 'New task created'),
                 "createdAt"
          FROM "Task" t WHERE "userId" = $1::uuid
          UNION ALL
          SELECT "id", 'NOTIFICATION',
                 COALESCE(to_jsonb(n)->>'title', 'New notification'),
                 "createdAt"
          FROM "Notification" n WHERE "userId" = $1::uuid
        ) AS activities
        ORDER BY "createdAt" DESC
        LIMIT 10`,
        [userId]
      );
      return result.rows;
    };

    // ---- fetch everything in parallel
    const [
      totalClients,
      totalProjects,
      totalProposals,
      totalInvoices,
      totalPayments,
      financials,
      revenueTrend,
      upcomingTasks,
      recentProjects,
      taskStatistics,
      unreadNotifications,
      recentActivities,
    ] = await Promise.all([
      getCount("Client"),
      getCount("Project"),
      getCount("Proposal"),
      getCount("Invoice"),
      getPaymentCount(),
      getFinancials(),
      getRevenueTrend(),
      getUpcomingTasks(),
      getRecentProjects(),
      getTaskStatistics(),
      getUnreadNotifications(),
      getRecentActivities(),
    ]);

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
          financials: {
            totalRevenue: financials.totalRevenue,
            outstanding: financials.outstanding,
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
          revenueTrend,
          upcomingTasks,
          recentProjects,
          recentActivities,
        },
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Dashboard analytics error:", error);

    if (error.code === "22P02") {
      return NextResponse.json(
        { success: false, message: "Invalid userId." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to retrieve dashboard analytics." },
      { status: 500 }
    );
  }
}