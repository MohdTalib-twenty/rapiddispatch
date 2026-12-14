import { STATUSES } from "./status.js";

const PRIORITIES = ["critical", "urgent", "normal"];

export type Priority = "critical" | "urgent" | "normal";

export type NewBooking = {
  patientName: string;
  phone: string;
  pickupLatitude: number;
  pickupLongitude: number;
  destinationHospital: string;
  priority: Priority;
};

export type FieldError = { field: string; message: string };

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function isNumberBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && value >= min && value <= max;
}

// Checks the request body and collects every problem, so the user sees all of them at once
export function validateBooking(body: unknown): { data: NewBooking } | { errors: FieldError[] } {
  const input = (body ?? {}) as Record<string, unknown>;
  const { patientName, phone, pickupLatitude, pickupLongitude, destinationHospital, priority } = input;
  const errors: FieldError[] = [];

  if (!isText(patientName)) {
    errors.push({ field: "patientName", message: "Patient name is required" });
  }
  if (!isText(phone) || !/^\+?\d{10,15}$/.test(phone)) {
    errors.push({ field: "phone", message: "Phone must have 10 to 15 digits" });
  }
  if (!isNumberBetween(pickupLatitude, -90, 90)) {
    errors.push({ field: "pickupLatitude", message: "Latitude must be a number from -90 to 90" });
  }
  if (!isNumberBetween(pickupLongitude, -180, 180)) {
    errors.push({ field: "pickupLongitude", message: "Longitude must be a number from -180 to 180" });
  }
  if (!isText(destinationHospital)) {
    errors.push({ field: "destinationHospital", message: "Destination hospital is required" });
  }
  if (!isText(priority) || !PRIORITIES.includes(priority)) {
    errors.push({ field: "priority", message: "Priority must be critical, urgent or normal" });
  }

  if (errors.length > 0) {
    return { errors };
  }
  // Every field passed its check above, so these types are safe
  return { data: input as NewBooking };
}

export type ListQuery = {
  status: string | null; // null means "do not filter"
  priority: string | null;
  page: number;
  limit: number;
};

// Checks the query string of GET /bookings, e.g. ?status=requested&page=2
export function validateListQuery(
  query: Record<string, unknown>,
): { data: ListQuery } | { errors: FieldError[] } {
  const { status, priority } = query;
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);
  const errors: FieldError[] = [];

  if (status !== undefined && !(isText(status) && (STATUSES as readonly string[]).includes(status))) {
    errors.push({ field: "status", message: `Status must be one of: ${STATUSES.join(", ")}` });
  }
  if (priority !== undefined && !(isText(priority) && PRIORITIES.includes(priority))) {
    errors.push({ field: "priority", message: "Priority must be critical, urgent or normal" });
  }
  if (!Number.isInteger(page) || page < 1 || page > 100000) {
    errors.push({ field: "page", message: "Page must be a whole number, 1 or more" });
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    errors.push({ field: "limit", message: "Limit must be a whole number from 1 to 100" });
  }

  if (errors.length > 0) {
    return { errors };
  }
  return {
    data: {
      status: (status as string | undefined) ?? null,
      priority: (priority as string | undefined) ?? null,
      page,
      limit,
    },
  };
}
