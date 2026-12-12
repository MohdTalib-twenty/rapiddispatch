import { Router } from "express";
import { withTransaction } from "../db.js";
import { validateBooking } from "../validation.js";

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
