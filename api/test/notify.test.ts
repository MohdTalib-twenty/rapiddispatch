import assert from "node:assert/strict";
import { it } from "node:test";
import { smsText } from "../src/notify.js";

it("builds the SMS text for an assignment", () => {
  const text = smsText({
    type: "booking.assigned",
    bookingId: 7,
    phone: "9000000000",
    vehicleNumber: "TS09XX1001",
    etaMinutes: 8,
  });
  assert.match(text, /TS09XX1001.*#7.*8 minutes/);
});
