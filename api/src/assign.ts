import type { Priority } from "./validation.js";

export type FreeAmbulance = {
  id: number;
  vehicleNumber: string;
  type: "BLS" | "ALS";
  latitude: number;
  longitude: number;
};

type Point = { latitude: number; longitude: number };

// Straight-line distance on the Earth's surface in km (haversine formula)
export function distanceKm(a: Point, b: Point): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// Critical bookings prefer ALS. Others prefer BLS, so that ALS stays free for critical ones.
// If the preferred type is not free, any free ambulance is better than none.
export function chooseAmbulance(
  free: FreeAmbulance[],
  pickup: Point,
  priority: Priority,
): FreeAmbulance | null {
  const preferredType = priority === "critical" ? "ALS" : "BLS";
  const preferred = free.filter((ambulance) => ambulance.type === preferredType);
  const candidates = preferred.length > 0 ? preferred : free;

  const byDistance = [...candidates].sort((a, b) => distanceKm(a, pickup) - distanceKm(b, pickup));
  return byDistance[0] ?? null;
}

// Rough estimate: assumes an average city speed of 25 km/h
export function etaMinutes(from: Point, to: Point): number {
  return Math.ceil((distanceKm(from, to) / 25) * 60);
}
