export type BookingEvent =
  | {
      type: "booking.assigned";
      bookingId: number;
      phone: string;
      vehicleNumber: string;
      etaMinutes: number;
    }
  | { type: "booking.completed"; bookingId: number; phone: string };

export function smsText(event: BookingEvent): string {
  if (event.type === "booking.assigned") {
    return `Ambulance ${event.vehicleNumber} is assigned to booking #${event.bookingId}. It should reach you in about ${event.etaMinutes} minutes.`;
  }
  return `Your trip for booking #${event.bookingId} is complete. Thank you.`;
}
