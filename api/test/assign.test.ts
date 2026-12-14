import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chooseAmbulance, distanceKm, etaMinutes, type FreeAmbulance } from "../src/assign.js";

const pickup = { latitude: 17.44, longitude: 78.38 };

// The higher the offset, the farther the ambulance is from the pickup
function ambulance(id: number, type: "BLS" | "ALS", offset: number): FreeAmbulance {
  return { id, type, vehicleNumber: `T${id}`, latitude: 17.44 + offset, longitude: 78.38 };
}

describe("assignment rules", () => {
  const nearBls = ambulance(1, "BLS", 0.01);
  const farAls = ambulance(2, "ALS", 0.05);
  const nearerAls = ambulance(3, "ALS", 0.03);

  it("sends the nearest ALS to a critical booking, even if a BLS is nearer", () => {
    assert.equal(chooseAmbulance([nearBls, farAls, nearerAls], pickup, "critical")?.id, 3);
  });

  it("sends a BLS to a critical booking when no ALS is free", () => {
    assert.equal(chooseAmbulance([nearBls], pickup, "critical")?.id, 1);
  });

  it("keeps ALS free: a normal booking gets a BLS even if an ALS is nearer", () => {
    const farBls = ambulance(4, "BLS", 0.09);
    assert.equal(chooseAmbulance([farBls, nearerAls], pickup, "normal")?.id, 4);
  });

  it("sends an ALS to an urgent booking when no BLS is free", () => {
    assert.equal(chooseAmbulance([farAls, nearerAls], pickup, "urgent")?.id, 3);
  });

  it("returns null when nothing is free", () => {
    assert.equal(chooseAmbulance([], pickup, "critical"), null);
  });

  it("measures distance and ETA", () => {
    const oneDegreeNorth = { latitude: 18.44, longitude: 78.38 };
    assert.ok(Math.abs(distanceKm(pickup, oneDegreeNorth) - 111.2) < 0.1);
    assert.equal(etaMinutes(pickup, pickup), 0);
  });
});
