import assert from "node:assert/strict";
import test from "node:test";

import {
  AnomalyService,
  demoRouteProfile,
} from "../apps/server/dist/modules/safety/services/AnomalyService.js";
import { DeliveryGateway } from "../apps/server/dist/modules/safety/services/DeliveryGateway.js";
import { LiveKitTokenService } from "../apps/server/dist/modules/safety/services/LiveKitTokenService.js";

const now = new Date("2026-06-18T18:30:00.000Z").toISOString();

test("normal route point does not produce an anomaly warning", () => {
  const service = new AnomalyService();
  service.seedDemoRoute();
  const result = service.evaluate({
    id: "normal",
    lat: 44.815,
    lon: 20.4672,
    accuracyMeters: 16,
    batteryPct: 73,
    networkState: "online",
    source: "demo_normal",
    createdAt: now,
  });

  assert.equal(result.shouldWarn, false);
  assert.equal(result.score < 0.75, true);
});

test("two consecutive deviation points produce warning eligibility", () => {
  const service = new AnomalyService();
  service.seedDemoRoute();
  const point = {
    id: "deviation",
    lat: 44.8218,
    lon: 20.4798,
    accuracyMeters: 18,
    batteryPct: 71,
    networkState: "online",
    source: "demo_deviation",
    createdAt: now,
  };

  assert.equal(service.evaluate(point).shouldWarn, false);
  assert.equal(service.evaluate(point).shouldWarn, true);
});

test("LiveKit token grants enforce one-way audio roles", () => {
  const service = new LiveKitTokenService();
  const publisher = service.createPublisherToken("alert-1");
  const subscriber = service.createSubscriberToken("alert-1");

  assert.equal(publisher.roomName, "sos_alert-1");
  assert.equal(publisher.grant.canPublish, true);
  assert.equal(publisher.grant.canSubscribe, false);
  assert.equal(subscriber.grant.canPublish, false);
  assert.equal(subscriber.grant.canSubscribe, true);
});

test("delivery gateway fans out warnings and SOS without blocking queued channels", async () => {
  const events = [];
  const io = {
    emit(event, payload) {
      events.push({ event, payload });
    },
  };
  const gateway = new DeliveryGateway(io);
  const alert = {
    id: "alert-test",
    severity: "sos",
    status: "sos_active",
    reason: "tap_pattern",
    sourceTransport: "backend",
    createdAt: now,
    deliveryAttempts: [],
  };

  const delivered = await gateway.fanOutAlert(alert);

  assert.equal(delivered.deliveryAttempts.length, 7);
  assert.equal(delivered.deliveryAttempts.some((attempt) => attempt.channel === "socket"), true);
  assert.equal(delivered.deliveryAttempts.some((attempt) => attempt.status === "queued"), true);
  assert.equal(events.some((item) => item.event === "safety:alert"), true);
});

test("demo route profile includes corridor and anchors for dashboard display", () => {
  assert.equal(demoRouteProfile.routeLine.length >= 5, true);
  assert.equal(demoRouteProfile.anchors.length, 2);
});
