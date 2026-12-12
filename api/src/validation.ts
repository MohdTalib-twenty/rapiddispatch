const PRIORITIES = ["critical", "urgent", "normal"];

export type NewBooking = {
  patientName: string;
  phone: string;
  pickupLatitude: number;
  pickupLongitude: number;
  destinationHospital: string;
  priority: string;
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
