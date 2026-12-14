export type Status =
  | "requested" | "assigned" | "en_route" | "at_pickup" | "to_hospital" | "completed" | "cancelled";
export type Priority = "critical" | "urgent" | "normal";

export type Booking = {
  id: number;
  patientName: string;
  phone: string;
  destinationHospital: string;
  priority: Priority;
  status: Status;
  ambulanceId: number | null;
};

export type Ambulance = {
  id: number;
  vehicleNumber: string;
  type: "BLS" | "ALS";
  status: "available" | "busy";
};

// One place for all API calls. Throws an Error with a readable message on failure.
export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json) {
    const details: { message: string }[] = json?.error?.details ?? [];
    const message = details.map((d) => d.message).join(". ") || json?.error?.message;
    throw new Error(message ?? "Cannot reach the server");
  }
  return json.data as T;
}
