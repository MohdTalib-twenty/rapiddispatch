import { Router } from "express";
import { pool } from "../db.js";

export const ambulancesRouter = Router();

// GET /ambulances
ambulancesRouter.get("/", async (_req, res) => {
  const result = await pool.query(
    `SELECT id, vehicle_number AS "vehicleNumber", type, latitude, longitude, status
     FROM ambulances
     ORDER BY id`,
  );
  res.json({ data: result.rows });
});
