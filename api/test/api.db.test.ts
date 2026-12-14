// Tests the real endpoints against a throw-away database (needs `docker compose up -d db`)
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import pg from "pg";
import type { Server } from "node:http";

const SERVER_URL = "postgres://dispatch:dispatch@localhost:5432";
const TEST_DB = "rapiddispatch_test";

let server: Server;
let base: string;
let pool: pg.Pool;

before(async () => {
  const admin = new pg.Client({ connectionString: `${SERVER_URL}/rapiddispatch` });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${TEST_DB}`);
  await admin.end();

  // Set this before the app is imported, so that it connects to the test database
  process.env.DATABASE_URL = `${SERVER_URL}/${TEST_DB}`;
  ({ pool } = await import("../src/db.js"));
  for (const file of ["01-schema.sql", "02-seed.sql"]) {
    await pool.query(await readFile(new URL(`../../db/${file}`, import.meta.url), "utf8"));
  }

  const { app } = await import("../src/app.js");
  server = app.listen(0); // 0 = any free port
  const address = server.address();
  assert.ok(address && typeof address === "object");
  base = `http://localhost:${address.port}`;
});

after(async () => {
  server.close();
  await pool.end();
});

async function call(method: string, path: string, body?: unknown) {
  const response = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as any };
}

async function createBooking(priority = "normal"): Promise<number> {
  const response = await call("POST", "/bookings", {
    patientName: "Test Patient",
    phone: "9000000000",
    pickupLatitude: 17.44,
    pickupLongitude: 78.38,
    destinationHospital: "Test Hospital",
    priority,
  });
  assert.equal(response.status, 201);
  return response.body.data.id;
}

describe("API with a real database", () => {
  it("takes a booking from requested to completed and frees the ambulance", async () => {
    const id = await createBooking("critical");
    const assigned = await call("POST", `/bookings/${id}/assign`);
    assert.equal(assigned.status, 200);

    for (const status of ["en_route", "at_pickup", "to_hospital", "completed"]) {
      assert.equal((await call("PATCH", `/bookings/${id}/status`, { status })).status, 200);
    }

    const detail = await call("GET", `/bookings/${id}`);
    assert.equal(detail.body.data.history.length, 6);
    const ambulances = await call("GET", "/ambulances");
    assert.ok(ambulances.body.data.every((a: any) => a.status === "available"));
    const events = await pool.query("SELECT payload->>'type' AS type FROM outbox ORDER BY id");
    assert.deepEqual(events.rows.map((r) => r.type), ["booking.assigned", "booking.completed"]);
  });

  it("rejects a skipped step with 409", async () => {
    const id = await createBooking();
    const response = await call("PATCH", `/bookings/${id}/status`, { status: "completed" });
    assert.equal(response.status, 409);
  });

  it("assigns one booking only once when two requests arrive together", async () => {
    const id = await createBooking();
    const results = await Promise.all([
      call("POST", `/bookings/${id}/assign`),
      call("POST", `/bookings/${id}/assign`),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    await call("PATCH", `/bookings/${id}/status`, { status: "cancelled" });
  });

  it("never gives one ambulance to two bookings, even with many requests at once", async () => {
    const ids: number[] = [];
    for (let i = 0; i < 20; i++) ids.push(await createBooking()); // 20 bookings, 12 ambulances

    const results = await Promise.all(ids.map((id) => call("POST", `/bookings/${id}/assign`)));
    const ok = results.filter((r) => r.status === 200);

    assert.equal(ok.length, 12);
    assert.equal(new Set(ok.map((r) => r.body.data.ambulanceId)).size, 12);
    assert.ok(results.every((r) => r.status === 200 || r.status === 409));
  });
});
