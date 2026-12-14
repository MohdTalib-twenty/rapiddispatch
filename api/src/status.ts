export const STATUSES = [
  "requested", "assigned", "en_route", "at_pickup", "to_hospital", "completed", "cancelled",
] as const;

export type Status = (typeof STATUSES)[number];

// For each status: the statuses a booking may move to next
const NEXT_STATUSES: Record<Status, Status[]> = {
  requested: ["assigned", "cancelled"],
  assigned: ["en_route", "cancelled"],
  en_route: ["at_pickup", "cancelled"],
  at_pickup: ["to_hospital", "cancelled"],
  to_hospital: ["completed"], // patient is on board, so no cancelling
  completed: [],
  cancelled: [],
};

export function canMove(from: Status, to: Status): boolean {
  return NEXT_STATUSES[from].includes(to);
}
