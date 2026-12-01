
import pool from "@/lib/db";

export async function GET() {
  try {
    const result = await pool.query(
      "SELECT NOW() AS database_time"
    );

    return Response.json({
      success: true,
      message: "FreelancePilot backend is connected to PostgreSQL.",
      database: "connected",
      timestamp: result.rows[0].database_time,
    });
  } catch (error) {
    console.error("Database health check failed:", error);

    return Response.json(
      {
        success: false,
        message: "Database connection failed.",
        database: "disconnected",
      },
      { status: 503 }
    );
  }
}