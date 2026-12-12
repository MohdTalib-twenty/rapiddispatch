import { Router } from "express";
import { pool, withTransaction } from "../db.js";
import { validateBooking, validateListQuery } from "../validation.js";

export const bookingsRouter = Router();

// Renames database columns (snake_case) to JSON fields (camelCase)
const BOOKING_COLUMNS = `
  id, patient_name AS "patientName", phone,
  pickup_latitude AS "pickupLatitude", pickup_longitude AS "pickupLongitude",
  destination_hospital AS "destinationHospital", priority, status,
  ambulance_id AS "ambulanceId", created_at AS "createdAt"`;

// POST /bookings
bookingsRouter.post("/", async (req, res) => {
  const checked = validateBooking(req.body);
  if ("errors" in checked) {
    res.status(422).json({
      error: { code: "validation_error", message: "Invalid input", details: checked.errors },
    });
    return;
  }
  const input = checked.data;

  const booking = await withTransaction(async (client) => {
    // $1, $2... are filled by pg separately, which prevents SQL injection
    const result = await client.query(
      `INSERT INTO bookings
         (patient_name, phone, pickup_latitude, pickup_longitude, destination_hospital, priority)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${BOOKING_COLUMNS}`,
      [
        input.patientName,
        input.phone,
        input.pickupLatitude,
        input.pickupLongitude,
        input.destinationHospital,
        input.priority,
      ],
    );
    const created = result.rows[0];

    await client.query(
      "INSERT INTO booking_status_history (booking_id, status) VALUES ($1, $2)",
      [created.id, created.status],
    );
    return created;
  });

  res.status(201).json({ data: booking });
});

// GET /bookings?status=&priority=&page=&limit=
bookingsRouter.get("/", async (req, res) => {
  const checked = validateListQuery(req.query);
  if ("errors" in checked) {
    res.status(422).json({
      error: { code: "validation_error", message: "Invalid query", details: checked.errors },
    });
    return;
  }
  const { status, priority, page, limit } = checked.data;

  // When a filter is null, its condition is always true
  const where = `
    WHERE ($1::text IS NULL OR status = $1)
      AND ($2::text IS NULL OR priority = $2)`;

  const count = await pool.query(`SELECT count(*)::int AS total FROM bookings ${where}`, [
    status,
    priority,
  ]);
  // Order: open bookings first, then critical > urgent > normal, then longest waiting
  const rows = await pool.query(
    `SELECT ${BOOKING_COLUMNS} FROM bookings ${where}
     ORDER BY
       status IN ('completed', 'cancelled'),
       CASE priority WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 ELSE 3 END,
       created_at, id
     LIMIT $3 OFFSET $4`,
    [status, priority, limit, (page - 1) * limit],
  );

  res.json({ data: rows.rows, meta: { page, limit, total: count.rows[0].total } });
});

// GET /bookings/:id
bookingsRouter.get("/:id", async (req, res) => {
  const notFound = { error: { code: "not_found", message: "Booking not found" } };
  const id = Number(req.params.id);
  // Text or a huge number can never be an id, so do not send it to the database
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    res.status(404).json(notFound);
    return;
  }

  const booking = await pool.query(`SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1`, [id]);
  if (booking.rows.length === 0) {
    res.status(404).json(notFound);
    return;
  }

  const history = await pool.query(
    `SELECT status, changed_at AS "changedAt" FROM booking_status_history
     WHERE booking_id = $1 ORDER BY id`,
    [id],
  );
  res.json({ data: { ...booking.rows[0], history: history.rows } });
});
