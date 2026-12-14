import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canMove, STATUSES, type Status } from "../src/status.js";

// Every move the brief allows. All other pairs must be rejected.
const ALLOWED = [
  "requested>assigned",
  "assigned>en_route",
  "en_route>at_pickup",
  "at_pickup>to_hospital",
  "to_hospital>completed",
  "requested>cancelled",
  "assigned>cancelled",
  "en_route>cancelled",
  "at_pickup>cancelled",
];

describe("status rules", () => {
  for (const from of STATUSES) {
    for (const to of STATUSES) {
      const expected = ALLOWED.includes(`${from}>${to}`);
      it(`${expected ? "allows" : "rejects"} ${from} -> ${to}`, () => {
        assert.equal(canMove(from as Status, to as Status), expected);
      });
    }
  }
});
