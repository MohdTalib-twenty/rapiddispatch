"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type Ambulance, type Booking, type Status } from "./api";
import { BookingCard } from "./BookingCard";
import { BookingForm } from "./BookingForm";

const COLUMNS: { status: Status; title: string }[] = [
  { status: "requested", title: "Requested" },
  { status: "assigned", title: "Assigned" },
  { status: "en_route", title: "En route" },
  { status: "at_pickup", title: "At pickup" },
  { status: "to_hospital", title: "To hospital" },
];

export default function Page() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [ambulances, setAmbulances] = useState<Ambulance[]>([]);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      // The API returns open bookings first, critical ones on top
      const [newBookings, newAmbulances] = await Promise.all([
        api<Booking[]>("GET", "/bookings?limit=100"),
        api<Ambulance[]>("GET", "/ambulances"),
      ]);
      setBookings(newBookings);
      setAmbulances(newAmbulances);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  // Poll every 3 seconds, so changes by other dispatchers appear without a reload
  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, [refresh]);

  const free = ambulances.filter((a) => a.status === "available");

  return (
    <>
      <header>
        <h1>RapidDispatch</h1>
        <span>
          {free.length} of {ambulances.length} ambulances free · {free.filter((a) => a.type === "ALS").length} ALS
        </span>
      </header>
      {error && <p className="error banner">{error}</p>}
      <main>
        <aside>
          <BookingForm onCreated={refresh} />
          <section className="panel">
            <h2>Ambulances</h2>
            <ul className="fleet">
              {ambulances.map((a) => (
                <li key={a.id}>
                  <span>{a.vehicleNumber} · {a.type}</span>
                  <span className={a.status}>{a.status}</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
        <div className="board">
          {COLUMNS.map((column) => {
            const items = bookings.filter((b) => b.status === column.status);
            return (
              <section key={column.status} className={`column ${column.status}`}>
                <h2>{column.title} <span>{items.length}</span></h2>
                {items.map((booking) => (
                  <BookingCard
                    key={booking.id}
                    booking={booking}
                    ambulance={ambulances.find((a) => a.id === booking.ambulanceId)}
                    onChanged={refresh}
                  />
                ))}
              </section>
            );
          })}
        </div>
      </main>
    </>
  );
}
