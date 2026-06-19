import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const testDir = mkdtempSync(path.join(tmpdir(), "shesafe-safety-"));
process.env.SAFETY_STORE_FILE = path.join(testDir, "safety-store.json");
process.env.SAFETY_DEMO_USER_ID = "demo-user-ana";
process.env.SAFETY_DEMO_CONTACT_ID = "contact-mila";
delete process.env.TWILIO_ACCOUNT_SID;
delete process.env.TWILIO_AUTH_TOKEN;
delete process.env.TWILIO_FROM_NUMBER;
delete process.env.TELEGRAM_BOT_TOKEN;
delete process.env.TELEGRAM_SAFE_CHAT_ID;
delete process.env.WHATSAPP_FROM;
delete process.env.WHATSAPP_TO;
delete process.env.RESEND_API_KEY;
delete process.env.RESEND_MAILER_SENDER;

const {
  AnomalyService,
  demoRouteProfile,
  getTimeBucket,
} = await import("../apps/server/dist/modules/safety/services/AnomalyService.js");
const { SafetyController } = await import(
  "../apps/server/dist/modules/safety/controllers/safety.controller.js"
);
const { DeliveryGateway } = await import(
  "../apps/server/dist/modules/safety/services/DeliveryGateway.js"
);
const { LiveKitTokenService } = await import(
  "../apps/server/dist/modules/safety/services/LiveKitTokenService.js"
);
const { safetyStore } = await import(
  "../apps/server/dist/modules/safety/services/SafetyStore.js"
);

const now = new Date("2026-06-18T18:30:00.000Z").toISOString();

function point(overrides = {}) {
  return {
    id: `point-${Math.random()}`,
    userId: "demo-user-ana",
    lat: 44.815,
    lon: 20.4672,
    accuracyMeters: 16,
    batteryPct: 73,
    networkState: "online",
    source: "demo_normal",
    mode: "demo_fast",
    createdAt: now,
    ...overrides,
  };
}

function sosAlert(overrides = {}) {
  const id = overrides.id ?? `alert-${Math.random()}`;
  return {
    id,
    userId: "demo-user-ana",
    userDisplayName: "Ana",
    severity: "sos",
    status: "sos_active",
    reason: "tap_pattern",
    sourceTransport: "backend",
    createdAt: now,
    location: point(),
    audioStatus: "idle",
    audioPolicy: {
      alertId: id,
      accessMode: "victim_started_one_way",
      safeContactCanListen: true,
      safeContactCanSpeak: false,
      safeContactCanStartMicrophone: false,
      startsOnlyAfterSos: true,
    },
    deliveryAttempts: [],
    ...overrides,
  };
}

test("time bucket boundaries are deterministic", () => {
  assert.equal(getTimeBucket(new Date("2026-06-15T05:59:00")), "weekday_night");
  assert.equal(getTimeBucket(new Date("2026-06-15T06:00:00")), "weekday_morning");
  assert.equal(getTimeBucket(new Date("2026-06-15T10:00:00")), "weekday_day");
  assert.equal(getTimeBucket(new Date("2026-06-15T16:00:00")), "weekday_evening");
  assert.equal(getTimeBucket(new Date("2026-06-20T08:00:00")), "weekend_morning");
});

test("normal route point does not produce an anomaly warning", async () => {
  await safetyStore.resetForTests({ routeProfile: demoRouteProfile });
  const service = new AnomalyService();
  const result = service.evaluate(point());

  assert.equal(result.action, "none");
  assert.equal(result.score.score < 0.75, true);
  assert.equal(
    result.score.explanationParts.some((part) =>
      part.toLowerCase().includes("route corridor"),
    ),
    true,
  );
});

test("two consecutive deviation points produce a warning but poor accuracy suppresses near-route false positives", async () => {
  await safetyStore.resetForTests({ routeProfile: demoRouteProfile });
  const service = new AnomalyService();
  const deviation = point({
    id: "deviation-1",
    lat: 44.8218,
    lon: 20.4798,
    source: "demo_deviation",
  });

  assert.equal(service.evaluate(deviation).action, "none");
  assert.equal(service.evaluate({ ...deviation, id: "deviation-2" }).action, "warning");

  const noisyNearRoute = point({ id: "noisy", accuracyMeters: 500 });
  const noisyResult = service.evaluate(noisyNearRoute);
  assert.equal(noisyResult.action, "none");
  assert.equal(noisyResult.score.ignoredBecauseAccuracy, true);
});

test("delivery gateway does not fake external channel success when credentials are absent", async () => {
  await safetyStore.resetForTests();
  const events = [];
  const io = {
    emit(event, payload) {
      events.push({ event, payload });
    },
  };
  const gateway = new DeliveryGateway(io);
  const delivered = await gateway.fanOutAlert(sosAlert({ id: "alert-delivery" }));

  assert.equal(delivered.deliveryAttempts.length, 7);
  assert.equal(
    delivered.deliveryAttempts.find((attempt) => attempt.channel === "socket").status,
    "delivered",
  );
  assert.equal(
    delivered.deliveryAttempts
      .filter((attempt) => attempt.channel !== "socket")
      .every((attempt) => ["skipped", "failed"].includes(attempt.status)),
    true,
  );
  assert.equal(
    delivered.deliveryAttempts.some(
      (attempt) => attempt.channel !== "socket" && attempt.status === "sent",
    ),
    false,
  );
  assert.equal(events.some((item) => item.event === "alert:delivery-updated"), true);
});

test("server accepted direct alerts are backend-sourced, not left as local", async () => {
  await safetyStore.resetForTests();
  const events = [];
  const io = {
    emit(event, payload) {
      events.push({ event, payload });
    },
  };
  const controller = new SafetyController(
    io,
    new DeliveryGateway(io),
    new AnomalyService(),
    new LiveKitTokenService(),
  );
  const response = {
    statusCode: null,
    payload: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
  };
  let nextError = null;

  await controller.createAlert(
    { body: sosAlert({ id: "alert-backend-source", sourceTransport: "local" }) },
    response,
    (error) => {
      nextError = error;
    },
  );

  assert.equal(nextError, null);
  assert.equal(response.statusCode, 201);
  assert.equal(response.payload.alert.sourceTransport, "backend");
  assert.equal(safetyStore.findAlert("alert-backend-source").sourceTransport, "backend");
});

test("LiveKit token service refuses fake tokens without credentials", async () => {
  await safetyStore.resetForTests();
  const service = new LiveKitTokenService();
  await assert.rejects(
    () => service.createPublisherToken(sosAlert({ id: "alert-livekit" }), "demo-user-ana"),
    /LIVEKIT_NOT_CONFIGURED/,
  );
});

test("LiveKit token grants enforce one-way roles and subscriber gating", async () => {
  process.env.LIVEKIT_API_KEY = "lk_test_key";
  process.env.LIVEKIT_API_SECRET = "test-secret";
  await safetyStore.resetForTests();
  const service = new LiveKitTokenService();
  const alert = sosAlert({ id: "alert-audio", audioStatus: "idle" });
  const contact = safetyStore.findSafeContact("demo-user-ana", "contact-mila");

  await assert.rejects(
    () => service.createSubscriberToken(alert, contact),
    /AUDIO_NOT_STARTED/,
  );

  const publisher = await service.createPublisherToken(alert, "demo-user-ana");
  const subscriber = await service.createSubscriberToken(
    { ...alert, audioStatus: "streaming" },
    contact,
  );

  assert.equal(publisher.roomName, "sos_alert-audio");
  assert.equal(publisher.token.split(".").length, 3);
  assert.equal(publisher.grant.canPublish, true);
  assert.equal(publisher.grant.canSubscribe, false);
  assert.equal(subscriber.grant.canPublish, false);
  assert.equal(subscriber.grant.canSubscribe, true);

  delete process.env.LIVEKIT_API_KEY;
  delete process.env.LIVEKIT_API_SECRET;
});

test("mesh envelope storage dedupes duplicate relay messages", async () => {
  await safetyStore.resetForTests();
  const envelope = {
    protocolVersion: "safewalk.mesh.v1",
    id: "mesh-1",
    originUserId: "demo-user-ana",
    alertId: "alert-mesh",
    kind: "sos",
    priority: 5,
    createdAt: now,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    hopLimit: 4,
    hopCount: 1,
    payload: {
      userDisplayName: "Ana",
      lat: 44.8218,
      lon: 20.4798,
      reason: "tap_pattern",
    },
  };

  assert.equal((await safetyStore.saveMeshEnvelope(envelope)).duplicate, false);
  assert.equal((await safetyStore.saveMeshEnvelope(envelope)).duplicate, true);
  assert.equal(safetyStore.meshEnvelopes.length, 1);
});

test("web safety API no longer contains a local fake backend", () => {
  const source = readFileSync(
    path.resolve("apps/web/lib/safety/api.ts"),
    "utf8",
  );
  assert.equal(source.includes("let localState"), false);
  assert.equal(source.includes("localPost"), false);
  assert.equal(source.includes("Promise.resolve({ alert"), false);
});

test("mobile mesh does not default to mock transport outside explicit demo mode", () => {
  const source = readFileSync(
    path.resolve("apps/mobile/src/safety/mesh/MeshService.ts"),
    "utf8",
  );
  assert.equal(source.includes("constructor(private transport: MeshTransport = new MockMeshTransport())"), false);
  assert.equal(source.includes('EXPO_PUBLIC_SAFETY_MESH_TRANSPORT === "mock"'), true);
  assert.equal(source.includes("new UnavailableMeshTransport()"), true);
});

test("mobile mesh transports do not expose stub capability as working behavior", () => {
  const transportInterface = readFileSync(
    path.resolve("apps/mobile/src/safety/mesh/transports/MeshTransport.ts"),
    "utf8",
  );
  const bridgefySource = readFileSync(
    path.resolve("apps/mobile/src/safety/mesh/transports/BridgefyTransport.ts"),
    "utf8",
  );
  const hiddenPanel = readFileSync(
    path.resolve("apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx"),
    "utf8",
  );

  assert.equal(transportInterface.includes('"stub"'), false);
  assert.equal(bridgefySource.includes('"stub"'), false);
  assert.equal(bridgefySource.includes("BRIDGEFY_TRANSPORT_UNAVAILABLE"), true);
  assert.equal(hiddenPanel.includes("Mock mesh ready"), false);
  assert.equal(hiddenPanel.includes("meshService.broadcast"), false);
});

test("production blocker matrix covers all 13 feature specs with exit evidence", () => {
  const source = readFileSync(
    path.resolve("docs/safety-production-blockers.md"),
    "utf8",
  );
  for (const feature of [
    "1. Sparse Location Sharing",
    "2. Route Anomaly Detection",
    "3. Location Request",
    "4. Disguised Walk Companion",
    "5. Smartwatch Trigger",
    "6. Tap-Pattern Trigger",
    "7. Action Button / App Shortcut",
    "8. Volume Button Trigger",
    "9. Voice Phrase Trigger",
    "10. Offline SMS And Mesh",
    "11. Alert Delivery Channels",
    "12. One-Way Audio Stream",
    "13. Silent Call Reverse Flow",
  ]) {
    assert.equal(source.includes(`### ${feature}`), true, `${feature} missing`);
  }
  assert.equal((source.match(/Required evidence:/g) || []).length, 13);
  assert.equal((source.match(/Unlock steps:/g) || []).length, 13);
});
