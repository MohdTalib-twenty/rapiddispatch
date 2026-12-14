"use client";

import { useState, type FormEvent } from "react";
import { api } from "./api";

// Sample places so the dispatcher does not have to type coordinates
const AREAS = [
  { name: "HITEC City", latitude: 17.4474, longitude: 78.3762 },
  { name: "Kukatpally", latitude: 17.4849, longitude: 78.4138 },
  { name: "Secunderabad", latitude: 17.4337, longitude: 78.5016 },
  { name: "Banjara Hills", latitude: 17.4126, longitude: 78.4392 },
  { name: "Charminar", latitude: 17.3616, longitude: 78.4747 },
  { name: "LB Nagar", latitude: 17.3457, longitude: 78.5522 },
];

const HOSPITALS = ["City Care Hospital", "Lakeview Hospital", "Sunrise Multispeciality"];

const EMPTY = {
  patientName: "",
  phone: "",
  pickupLatitude: "",
  pickupLongitude: "",
  destinationHospital: HOSPITALS[0]!,
  priority: "normal",
};

export function BookingForm({ onCreated }: { onCreated: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const change = (field: keyof typeof EMPTY, value: string) =>
    setForm((old) => ({ ...old, [field]: value }));

  function chooseArea(name: string) {
    const area = AREAS.find((a) => a.name === name);
    if (!area) return;
    change("pickupLatitude", String(area.latitude));
    change("pickupLongitude", String(area.longitude));
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); // stop the full page reload
    setSaving(true);
    setError("");
    try {
      // An empty box must stay empty (null), because Number("") would become 0
      const toNumber = (text: string) => (text.trim() === "" ? null : Number(text));
      await api("POST", "/bookings", {
        ...form,
        pickupLatitude: toNumber(form.pickupLatitude),
        pickupLongitude: toNumber(form.pickupLongitude),
      });
      setForm(EMPTY);
      onCreated();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2>New booking</h2>
      <label>
        Patient name
        <input value={form.patientName} onChange={(e) => change("patientName", e.target.value)} />
      </label>
      <label>
        Phone
        <input value={form.phone} onChange={(e) => change("phone", e.target.value)} placeholder="9000000000" />
      </label>
      <label>
        Pickup area
        <select value="" onChange={(e) => chooseArea(e.target.value)}>
          <option value="">Choose to fill coordinates</option>
          {AREAS.map((a) => <option key={a.name}>{a.name}</option>)}
        </select>
      </label>
      <div className="row">
        <label>
          Latitude
          <input value={form.pickupLatitude} inputMode="decimal" onChange={(e) => change("pickupLatitude", e.target.value)} />
        </label>
        <label>
          Longitude
          <input value={form.pickupLongitude} inputMode="decimal" onChange={(e) => change("pickupLongitude", e.target.value)} />
        </label>
      </div>
      <label>
        Destination hospital
        <select value={form.destinationHospital} onChange={(e) => change("destinationHospital", e.target.value)}>
          {HOSPITALS.map((h) => <option key={h}>{h}</option>)}
        </select>
      </label>
      <label>
        Priority
        <select value={form.priority} onChange={(e) => change("priority", e.target.value)}>
          <option value="critical">Critical</option>
          <option value="urgent">Urgent</option>
          <option value="normal">Normal</option>
        </select>
      </label>
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={saving}>{saving ? "Saving..." : "Create booking"}</button>
    </form>
  );
}
