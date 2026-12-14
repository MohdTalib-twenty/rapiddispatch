"use client";

import { useState } from "react";
import { api, type Ambulance, type Booking, type Status } from "./api";

// The button to show for each status. "requested" has Assign instead.
const NEXT: Partial<Record<Status, { status: Status; label: string }>> = {
  assigned: { status: "en_route", label: "Mark en route" },
  en_route: { status: "at_pickup", label: "Mark at pickup" },
  at_pickup: { status: "to_hospital", label: "Mark to hospital" },
  to_hospital: { status: "completed", label: "Mark completed" },
};

type Props = { booking: Booking; ambulance: Ambulance | undefined; onChanged: () => void };

export function BookingCard({ booking, ambulance, onChanged }: Props) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const next = NEXT[booking.status];

  async function run(method: string, path: string, body?: unknown) {
    setBusy(true); // blocks double clicks
    setError("");
    try {
      await api(method, `/bookings/${booking.id}${path}`, body);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onChanged(); // refresh even after an error: someone else may have changed it
    }
  }

  return (
    <article className={`card ${booking.priority}`}>
      <div className="card-top">
        <strong>#{booking.id} {booking.patientName}</strong>
        <span className="badge">{booking.priority}</span>
      </div>
      <p>{booking.phone} · to {booking.destinationHospital}</p>
      {ambulance && <p>🚑 {ambulance.vehicleNumber} ({ambulance.type})</p>}
      {error && <p className="error">{error}</p>}
      <div className="actions">
        {booking.status === "requested" && (
          <button className="primary" disabled={busy} onClick={() => run("POST", "/assign")}>
            Assign ambulance
          </button>
        )}
        {next && (
          <button className="primary" disabled={busy} onClick={() => run("PATCH", "/status", { status: next.status })}>
            {next.label}
          </button>
        )}
        {booking.status !== "to_hospital" && (
          <button disabled={busy} onClick={() => run("PATCH", "/status", { status: "cancelled" })}>
            Cancel
          </button>
        )}
      </div>
    </article>
  );
}
