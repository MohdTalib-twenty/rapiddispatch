import { Router } from "express";
import { pool } from "../db.js";
import { ApiError } from "../errors.js";

export const summaryRouter = Router();

// GET /summary?date=2026-12-12   (a day in Indian time; default is today)
summaryRouter.get("/", async (req, res) => {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const date = req.query.date ?? today;
  const isRealDate =
    typeof date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date)) &&
    new Date(date).toISOString().startsWith(date);
  if (!isRealDate) {
    throw new ApiError(422, "validation_error", "Date must look like 2026-12-12");
  }

  const createdThatDay = "(b.created_at AT TIME ZONE 'Asia/Kolkata')::date = $1";

  const counts = await pool.query(
    `SELECT b.status, count(*)::int AS count FROM bookings b
     WHERE ${createdThatDay} GROUP BY b.status`,
    [date],
  );
  // requested time = created_at; at_pickup time comes from the history table
  const average = await pool.query(
    `SELECT (avg(EXTRACT(EPOCH FROM (h.changed_at - b.created_at))) / 60)::float AS minutes
     FROM bookings b
     JOIN booking_status_history h ON h.booking_id = b.id AND h.status = 'at_pickup'
     WHERE ${createdThatDay}`,
    [date],
  );

  res.json({
    data: {
      date,
      bookingsByStatus: Object.fromEntries(counts.rows.map((row) => [row.status, row.count])),
      averageMinutesToPickup: average.rows[0].minutes, // null when no booking reached pickup
    },
  });
});
