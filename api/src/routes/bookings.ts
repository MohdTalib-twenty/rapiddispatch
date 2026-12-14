import { Router } from "express";
import { chooseAmbulance, etaMinutes, type FreeAmbulance } from "../assign.js";
import { pool, withTransaction } from "../db.js";
import { ApiError } from "../errors.js";
import { canMove, STATUSES, type Status } from "../status.js";
import { validateBooking, validateListQuery } from "../validation.js";

export const bookingsRouter = Router();

// Renames database columns (snake_case) to JSON fields (camelCase)
const BOOKING_COLUMNS = `
  id, patient_name AS "patientName", phone,
  pickup_latitude AS "pickupLatitude", pickup_longitude AS "pickupLongitude",
  destination_hospital AS "destinationHospital", priority, status,
  ambulance_id AS "ambulanceId", created_at AS "createdAt"`;

// Turns the :id from the URL into a number. Anything that cannot be an id is "not found".
function parseId(text: string): number {
  const id = Number(text);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    throw new ApiError(404, "not_found", "Booking not found");
  }
  return id;
}

// POST /bookings
bookingsRouter.post("/", async (req, res) => {
  const checked = validateBooking(req.body);
  if ("errors" in checked) {
    throw new ApiError(422, "validation_error", "Invalid input", checked.errors);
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
    throw new ApiError(422, "validation_error", "Invalid query", checked.errors);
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
  const id = parseId(req.params.id);

  const booking = await pool.query(`SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1`, [id]);
  if (booking.rows.length === 0) {
    throw new ApiError(404, "not_found", "Booking not found");
  }

  const history = await pool.query(
    `SELECT status, changed_at AS "changedAt" FROM booking_status_history
     WHERE booking_id = $1 ORDER BY id`,
    [id],
  );
  res.json({ data: { ...booking.rows[0], history: history.rows } });
});

// POST /bookings/:id/assign
bookingsRouter.post("/:id/assign", async (req, res) => {
  const id = parseId(req.params.id);

  const assigned = await withTransaction(async (client) => {
    // 1. Lock the booking, so it cannot be assigned twice
    const found = await client.query(
      `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const booking = found.rows[0];
    if (!booking) {
      throw new ApiError(404, "not_found", "Booking not found");
    }
    if (!canMove(booking.status, "assigned")) {
      throw new ApiError(409, "invalid_transition", `Booking is already ${booking.status}`);
    }

    // 2. Lock the free ambulances. A second assign waits here until we COMMIT,
    //    and then no longer sees the ambulance that we took.
    const free = await client.query<FreeAmbulance>(
      `SELECT id, vehicle_number AS "vehicleNumber", type, latitude, longitude
       FROM ambulances WHERE status = 'available' ORDER BY id FOR UPDATE`,
    );
    const pickup = { latitude: booking.pickupLatitude, longitude: booking.pickupLongitude };
    const ambulance = chooseAmbulance(free.rows, pickup, booking.priority);
    if (!ambulance) {
      throw new ApiError(409, "no_ambulance", "No ambulance is available right now");
    }
    const eta = etaMinutes(ambulance, pickup);

    // 3. Save everything together
    await client.query("UPDATE ambulances SET status = 'busy' WHERE id = $1", [ambulance.id]);
    const updated = await client.query(
      `UPDATE bookings SET status = 'assigned', ambulance_id = $2 WHERE id = $1
       RETURNING ${BOOKING_COLUMNS}`,
      [id, ambulance.id],
    );
    await client.query(
      "INSERT INTO booking_status_history (booking_id, status) VALUES ($1, 'assigned')",
      [id],
    );
    await client.query("INSERT INTO outbox (payload) VALUES ($1)", [
      {
        type: "booking.assigned",
        bookingId: id,
        phone: booking.phone,
        vehicleNumber: ambulance.vehicleNumber,
        etaMinutes: eta,
      },
    ]);
    return { ...updated.rows[0], vehicleNumber: ambulance.vehicleNumber, etaMinutes: eta };
  });

  res.json({ data: assigned });
});

// PATCH /bookings/:id/status   body: { "status": "en_route" }
bookingsRouter.patch("/:id/status", async (req, res) => {
  const id = parseId(req.params.id);
  const next: Status = req.body?.status;
  if (!STATUSES.includes(next)) {
    throw new ApiError(422, "validation_error", `Status must be one of: ${STATUSES.join(", ")}`);
  }
  if (next === "assigned") {
    throw new ApiError(409, "invalid_transition", "Use POST /bookings/:id/assign to assign");
  }

  const booking = await withTransaction(async (client) => {
    // FOR UPDATE locks this row, so two requests cannot change the same booking at once
    const found = await client.query(
      "SELECT status, ambulance_id, phone FROM bookings WHERE id = $1 FOR UPDATE",
      [id],
    );
    const current = found.rows[0];
    if (!current) {
      throw new ApiError(404, "not_found", "Booking not found");
    }
    if (!canMove(current.status, next)) {
      throw new ApiError(409, "invalid_transition", `Cannot move from ${current.status} to ${next}`);
    }

    const updated = await client.query(
      `UPDATE bookings SET status = $2 WHERE id = $1 RETURNING ${BOOKING_COLUMNS}`,
      [id, next],
    );
    await client.query("INSERT INTO booking_status_history (booking_id, status) VALUES ($1, $2)", [
      id,
      next,
    ]);

    // The trip is over, so the ambulance is free again
    if ((next === "completed" || next === "cancelled") && current.ambulance_id !== null) {
      await client.query("UPDATE ambulances SET status = 'available' WHERE id = $1", [
        current.ambulance_id,
      ]);
    }
    // Save the event in the same transaction; it is sent to the queue later
    if (next === "completed") {
      await client.query("INSERT INTO outbox (payload) VALUES ($1)", [
        { type: "booking.completed", bookingId: id, phone: current.phone },
      ]);
    }
    return updated.rows[0];
  });

  res.json({ data: booking });
});
