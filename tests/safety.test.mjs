import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";

const nodeRequire = createRequire(import.meta.url);
const ts = nodeRequire("../apps/server/node_modules/typescript");

const testDir = mkdtempSync(path.join(tmpdir(), "shesafe-safety-"));
process.env.SAFETY_STORE_FILE = path.join(testDir, "safety-store.json");
process.env.LOCAL_AUTH_STORE_FILE = path.join(testDir, "local-auth-store.json");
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

const { AnomalyService, demoRouteProfile, getTimeBucket } = await import(
  "../apps/server/dist/modules/safety/services/AnomalyService.js"
);
const { SafetyController } = await import(
  "../apps/server/dist/modules/safety/controllers/safety.controller.js"
);
const { AlertMessageComposer, DeliveryGateway } = await import(
  "../apps/server/dist/modules/safety/services/DeliveryGateway.js"
);
const { LiveKitTokenService } = await import(
  "../apps/server/dist/modules/safety/services/LiveKitTokenService.js"
);
const { safetyStore } = await import(
  "../apps/server/dist/modules/safety/services/SafetyStore.js"
);
const { DeviceService } = await import(
  "../apps/server/dist/services/device.service.js"
);
const { localAuthStore } = await import(
  "../apps/server/dist/services/localAuthStore.js"
);

const now = new Date("2026-06-18T18:30:00.000Z").toISOString();

function loadTsModule(relativePath, requireMap = {}) {
  const absolutePath = path.resolve(relativePath);
  const source = readFileSync(absolutePath, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      esModuleInterop: true,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: absolutePath,
  }).outputText;
  const module = { exports: {} };
  const sandbox = {
    console,
    Date,
    Error,
    Math,
    Object,
    Promise,
    URL,
    clearTimeout,
    module,
    process,
    require(specifier) {
      if (specifier in requireMap) return requireMap[specifier];
      throw new Error(
        `Unexpected test import ${specifier} from ${relativePath}`,
      );
    },
    setTimeout,
    exports: module.exports,
  };
  vm.runInNewContext(output, sandbox, { filename: absolutePath });
  return module.exports;
}

function makeIo(events = []) {
  return {
    emit(event, payload) {
      events.push({ event, payload });
      return true;
    },
    to(room) {
      events.push({ event: "io:to", payload: room });
      return this;
    },
  };
}

function makeResponse() {
  return {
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
}

function makeController(events = []) {
  const io = makeIo(events);
  return new SafetyController(
    io,
    new DeliveryGateway(io),
    new AnomalyService(),
    new LiveKitTokenService(),
  );
}

async function invoke(method, req = {}) {
  const response = makeResponse();
  let nextError = null;
  await method(
    {
      body: {},
      params: {},
      ...req,
      body: req.body ?? {},
      params: req.params ?? {},
    },
    response,
    (error) => {
      nextError = error;
    },
  );
  return { response, nextError };
}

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
  assert.equal(
    getTimeBucket(new Date("2026-06-15T06:00:00")),
    "weekday_morning",
  );
  assert.equal(getTimeBucket(new Date("2026-06-15T10:00:00")), "weekday_day");
  assert.equal(
    getTimeBucket(new Date("2026-06-15T16:00:00")),
    "weekday_evening",
  );
  assert.equal(
    getTimeBucket(new Date("2026-06-20T08:00:00")),
    "weekend_morning",
  );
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

test("route anomaly scoring does not silently use the demo route when no profile is trained", async () => {
  await safetyStore.resetForTests({ routeProfile: null });
  const service = new AnomalyService();
  const result = service.evaluate(
    point({
      id: "no-profile-deviation",
      lat: 44.9001,
      lon: 20.6101,
    }),
  );

  assert.equal(result.action, "none");
  assert.equal(result.score.score, 0);
  assert.equal(result.score.reason, "No route profile trained.");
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
  assert.equal(
    service.evaluate({ ...deviation, id: "deviation-2" }).action,
    "warning",
  );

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
  const delivered = await gateway.fanOutAlert(
    sosAlert({ id: "alert-delivery" }),
  );

  assert.equal(delivered.deliveryAttempts.length, 7);
  assert.equal(
    delivered.deliveryAttempts.find((attempt) => attempt.channel === "socket")
      .status,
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
  assert.equal(
    events.some((item) => item.event === "alert:delivery-updated"),
    true,
  );
});

test("delivery gateway uses severity-specific channels and rich actionable messages", async () => {
  await safetyStore.resetForTests();
  const io = makeIo();
  const gateway = new DeliveryGateway(io);
  const warning = await gateway.fanOutAlert(
    sosAlert({
      id: "alert-warning-delivery",
      severity: "warning",
      status: "warning",
      reason: "route_anomaly",
    }),
  );
  const sos = await gateway.fanOutAlert(sosAlert({ id: "alert-sos-delivery" }));
  const warningChannels = warning.deliveryAttempts.map(
    (attempt) => attempt.channel,
  );
  const sosChannels = sos.deliveryAttempts.map((attempt) => attempt.channel);

  assert.deepEqual(warningChannels, ["socket", "push", "telegram", "sms"]);
  assert.deepEqual(sosChannels, [
    "socket",
    "push",
    "sms",
    "telegram",
    "whatsapp",
    "voice_call",
    "email",
  ]);
  assert.equal(sosChannels.includes("mock_police"), false);

  const message = new AlertMessageComposer().composeText(sos);
  assert.match(message, /SOS from Ana/);
  assert.match(message, /Reason: tap pattern/);
  assert.match(message, /https:\/\/maps\.google\.com\/\?q=/);
  assert.match(message, /Accuracy: 16m/);
  assert.match(message, /Alert ID: alert-sos-delivery/);
  assert.match(message, /Dashboard:/);
  assert.match(message, /Acknowledge:/);
  assert.match(message, /Live audio may be available/);
});

test("location request lifecycle enforces contact authorization, expiry, fulfillment, and socket events", async () => {
  await safetyStore.resetForTests({
    locations: [point({ id: "loc-existing" })],
  });
  const events = [];
  const controller = makeController(events);

  const unauthorized = await invoke(controller.requestLocation, {
    body: {
      targetUserId: "demo-user-ana",
      requesterContactId: "not-a-contact",
    },
  });
  assert.equal(unauthorized.nextError, null);
  assert.equal(unauthorized.response.statusCode, 403);
  assert.equal(unauthorized.response.payload.error, "CONTACT_NOT_AUTHORIZED");

  const created = await invoke(controller.requestLocation, {
    body: { targetUserId: "demo-user-ana", requesterContactId: "contact-mila" },
  });
  assert.equal(created.nextError, null);
  assert.equal(created.response.statusCode, 202);
  assert.equal(created.response.payload.request.status, "pending");
  assert.equal(created.response.payload.lastKnownLocation.id, "loc-existing");
  assert.equal(
    events.some((item) => item.event === "location:request"),
    true,
  );

  const missingPoint = await invoke(controller.fulfillLocationRequest, {
    params: { requestId: created.response.payload.request.id },
    body: { locationPointId: "missing-point" },
  });
  assert.equal(missingPoint.response.statusCode, 400);
  assert.equal(missingPoint.response.payload.error, "LOCATION_POINT_NOT_FOUND");

  const fresh = await safetyStore.saveLocation(
    point({ id: "loc-fresh-request", source: "fresh_request" }),
  );
  const fulfilled = await invoke(controller.fulfillLocationRequest, {
    params: { requestId: created.response.payload.request.id },
    body: { locationPointId: fresh.id },
  });
  assert.equal(fulfilled.nextError, null);
  assert.equal(fulfilled.response.statusCode, 200);
  assert.equal(fulfilled.response.payload.request.status, "fulfilled");
  assert.equal(
    fulfilled.response.payload.request.fulfilledLocationPointId,
    fresh.id,
  );

  const idempotent = await invoke(controller.fulfillLocationRequest, {
    params: { requestId: created.response.payload.request.id },
    body: { locationPointId: fresh.id },
  });
  assert.equal(idempotent.response.statusCode, 200);
  assert.equal(idempotent.response.payload.request.status, "fulfilled");

  const expiredRequest = {
    id: "locreq-expired",
    requesterContactId: "contact-mila",
    targetUserId: "demo-user-ana",
    status: "pending",
    transport: "socket",
    latestLocationPointIdAtRequest: null,
    createdAt: new Date(Date.now() - 120_000).toISOString(),
    expiresAt: new Date(Date.now() - 60_000).toISOString(),
  };
  await safetyStore.upsertLocationRequest(expiredRequest);
  const expired = await invoke(controller.fulfillLocationRequest, {
    params: { requestId: expiredRequest.id },
    body: { locationPointId: fresh.id },
  });
  assert.equal(expired.response.statusCode, 409);
  assert.equal(expired.response.payload.error, "REQUEST_EXPIRED");
  assert.equal(expired.response.payload.request.status, "expired");
});

test("location endpoint validates coordinates and latest lookup is user-scoped", async () => {
  await safetyStore.resetForTests();
  const controller = makeController();

  const invalid = await invoke(controller.postLocation, {
    body: point({ id: "bad-coord", lat: 120 }),
  });
  assert.equal(invalid.response.statusCode, null);
  assert.match(
    String(invalid.nextError),
    /Number must be less than or equal to 90/,
  );

  const created = await invoke(controller.postLocation, {
    body: point({ id: "loc-valid", userId: "demo-user-ana" }),
  });
  assert.equal(created.nextError, null);
  assert.equal(created.response.statusCode, 201);
  assert.equal(created.response.payload.point.id, "loc-valid");

  const latest = await invoke(controller.latestLocation, {
    params: { userId: "demo-user-ana" },
  });
  assert.equal(latest.response.statusCode, 200);
  assert.equal(latest.response.payload.location.id, "loc-valid");

  const missing = await invoke(controller.latestLocation, {
    params: { userId: "other-user" },
  });
  assert.equal(missing.response.statusCode, 404);
  assert.equal(missing.response.payload.error, "NO_LOCATION");
});

test("device service uses durable local fallback when Mongo is unavailable", async () => {
  const service = new DeviceService();
  const user = await localAuthStore.createUser({
    firstName: "Mobile",
    lastName: "Tester",
    email: "mobile-device@example.com",
    password: "Passw0rd!",
  });

  const addResult = await service.addDevice({
    userId: user._id,
    deviceId: "sim-device-1",
    deviceName: "iPhone 17",
    deviceIcon: "phone-portrait-outline",
    deviceOS: "iOS",
    deviceManufacturer: "Apple",
    deviceModel: "iPhone Simulator",
    isTracking: true,
    devicePreferences: { pushNotification: true },
  });
  assert.equal(addResult.isNew, true);
  assert.equal(addResult.device.deviceId, "sim-device-1");

  const duplicate = await service.addDevice({
    userId: user._id,
    deviceId: "sim-device-1",
    deviceName: "iPhone 17",
    deviceIcon: "phone-portrait-outline",
    deviceOS: "iOS",
    deviceManufacturer: "Apple",
    deviceModel: "iPhone Simulator",
    isTracking: true,
    devicePreferences: { pushNotification: true },
  });
  assert.equal(duplicate.isNew, false);

  const found = await service.getDevice(user._id, "sim-device-1");
  assert.equal(found.device.deviceName, "iPhone 17");

  const edited = await service.editDeviceInfo({
    userId: user._id,
    deviceId: "sim-device-1",
    deviceName: "Personal iPhone",
    deviceIcon: "shield-checkmark-outline",
  });
  assert.equal(edited.device.deviceName, "Personal iPhone");

  const list = await service.getAllDevices(user._id);
  assert.equal(list.devices.length, 1);
  assert.equal(list.devices[0].devicePreferences.pushNotification, true);

  await service.updateDeviceNotificationPreferences(user._id, "sim-device-1");
  const toggled = await service.getDevice(user._id, "sim-device-1");
  assert.equal(toggled.device.devicePreferences.pushNotification, false);

  await service.deleteDevice(user._id, "sim-device-1");
  await assert.rejects(
    () => service.getDevice(user._id, "sim-device-1"),
    /Device not found/,
  );
});

test("mesh ingest rejects expired envelopes, dedupes duplicates, and turns SOS relays into mesh alerts", async () => {
  await safetyStore.resetForTests();
  const events = [];
  const controller = makeController(events);
  const baseEnvelope = {
    protocolVersion: "safewalk.mesh.v1",
    id: "mesh-controller-1",
    originUserId: "demo-user-ana",
    alertId: "alert-from-mesh",
    kind: "sos",
    priority: 5,
    createdAt: now,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    hopLimit: 4,
    hopCount: 2,
    payload: {
      userDisplayName: "Ana",
      lat: 44.8218,
      lon: 20.4798,
      accuracyMeters: 18,
      batteryPct: 47,
      reason: "mesh_relay_test",
    },
    relayPath: ["phone-a", "phone-b"],
  };

  const expired = await invoke(controller.ingestMesh, {
    body: {
      ...baseEnvelope,
      id: "mesh-expired",
      expiresAt: new Date(Date.now() - 1_000).toISOString(),
    },
  });
  assert.equal(expired.response.statusCode, 400);
  assert.equal(expired.response.payload.error, "MESH_ENVELOPE_EXPIRED");

  const relayPing = await invoke(controller.ingestMesh, {
    body: {
      ...baseEnvelope,
      id: "mesh-relay-ping",
      kind: "relay_ping",
      alertId: undefined,
      priority: 1,
      payload: { message: "relay health" },
    },
  });
  assert.equal(relayPing.response.statusCode, 200);
  assert.equal(relayPing.response.payload.ingested, true);
  assert.equal(safetyStore.alerts.length, 0);

  const ingested = await invoke(controller.ingestMesh, { body: baseEnvelope });
  assert.equal(ingested.nextError, null);
  assert.equal(ingested.response.statusCode, 201);
  assert.equal(ingested.response.payload.alert.sourceTransport, "mesh");
  assert.equal(ingested.response.payload.alert.id, "alert-from-mesh");
  assert.equal(
    ingested.response.payload.alert.deliveryAttempts.some(
      (attempt) => attempt.channel === "mesh" && attempt.status === "delivered",
    ),
    true,
  );
  assert.equal(
    events.some((item) => item.event === "alert:mesh-relayed"),
    true,
  );

  const duplicate = await invoke(controller.ingestMesh, { body: baseEnvelope });
  assert.equal(duplicate.response.statusCode, 200);
  assert.equal(duplicate.response.payload.duplicate, true);
  assert.equal(duplicate.response.payload.ingested, false);
});

test("audio endpoints enforce SOS state, subscriber permissions, and resolve-stop semantics", async () => {
  await safetyStore.resetForTests();
  const controller = makeController();
  const warning = await safetyStore.upsertAlert(
    sosAlert({
      id: "alert-warning-audio",
      severity: "warning",
      status: "warning",
      audioStatus: "idle",
    }),
  );
  const sos = await safetyStore.upsertAlert(
    sosAlert({
      id: "alert-live-audio-flow",
      severity: "sos",
      status: "sos_active",
      audioStatus: "idle",
    }),
  );

  const missing = await invoke(controller.audioStarted, {
    params: { alertId: "missing" },
  });
  assert.equal(missing.response.statusCode, 404);
  assert.equal(missing.response.payload.error, "ALERT_NOT_FOUND");

  const warningStart = await invoke(controller.audioStarted, {
    params: { alertId: warning.id },
  });
  assert.equal(warningStart.response.statusCode, 409);
  assert.equal(warningStart.response.payload.error, "SOS_NOT_ACTIVE");

  const subscriberTooEarly = await invoke(controller.subscriberToken, {
    params: { alertId: sos.id },
    body: { contactId: "contact-mila" },
  });
  assert.equal(subscriberTooEarly.response.statusCode, 409);
  assert.equal(subscriberTooEarly.response.payload.error, "AUDIO_NOT_STARTED");

  const started = await invoke(controller.audioStarted, {
    params: { alertId: sos.id },
  });
  assert.equal(started.response.statusCode, 200);
  assert.equal(started.response.payload.alert.audioStatus, "streaming");
  assert.equal(
    started.response.payload.alert.audioRoomName,
    "sos_alert-live-audio-flow",
  );

  const unauthorized = await invoke(controller.subscriberToken, {
    params: { alertId: sos.id },
    body: { contactId: "not-a-contact" },
  });
  assert.equal(unauthorized.response.statusCode, 403);
  assert.equal(unauthorized.response.payload.error, "AUDIO_NOT_ALLOWED");

  const unconfigured = await invoke(controller.subscriberToken, {
    params: { alertId: sos.id },
    body: { contactId: "contact-mila" },
  });
  assert.equal(unconfigured.response.statusCode, 503);
  assert.equal(unconfigured.response.payload.error, "LIVEKIT_NOT_CONFIGURED");

  const resolved = await invoke(controller.resolveAlert, {
    params: { alertId: sos.id },
  });
  assert.equal(resolved.response.statusCode, 200);
  assert.equal(resolved.response.payload.alert.status, "resolved");
  assert.equal(resolved.response.payload.alert.audioStatus, "stopped");

  const chunk = await invoke(controller.uploadAudioChunk, {
    params: { alertId: sos.id },
    body: {
      id: "audio-proof-1",
      localUri: "file:///tmp/audio-proof-1.m4a",
      durationSeconds: 15,
    },
  });
  assert.equal(chunk.response.statusCode, 201);
  assert.equal(chunk.response.payload.chunk.status, "uploaded");
  assert.equal(
    safetyStore.audioChunks.some((item) => item.id === "audio-proof-1"),
    true,
  );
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
    {
      body: sosAlert({ id: "alert-backend-source", sourceTransport: "local" }),
    },
    response,
    (error) => {
      nextError = error;
    },
  );

  assert.equal(nextError, null);
  assert.equal(response.statusCode, 201);
  assert.equal(response.payload.alert.sourceTransport, "backend");
  assert.equal(
    safetyStore.findAlert("alert-backend-source").sourceTransport,
    "backend",
  );
});

test("safety state endpoint does not auto-seed demo route data", async () => {
  await safetyStore.resetForTests({ routeProfile: null });
  const controller = new SafetyController(
    { emit() {} },
    new DeliveryGateway({ emit() {} }),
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

  await controller.getState({}, response, (error) => {
    nextError = error;
  });

  assert.equal(nextError, null);
  assert.equal(response.statusCode, 200);
  assert.equal(response.payload.routeProfile, null);
});

test("LiveKit token service refuses fake tokens without credentials", async () => {
  await safetyStore.resetForTests();
  const service = new LiveKitTokenService();
  await assert.rejects(
    () =>
      service.createPublisherToken(
        sosAlert({ id: "alert-livekit" }),
        "demo-user-ana",
      ),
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
  assert.equal(source.includes("dashboard-demo-relay"), false);
  assert.equal(source.includes("seedDemoRoute"), false);
  assert.equal(source.includes("createAlert"), false);
  assert.equal(source.includes("ingestMesh"), false);
});

test("web dashboard does not fabricate locations, alerts, or mesh relays", () => {
  const source = readFileSync(
    path.resolve("apps/web/features/safety/components/SafetyDashboard.tsx"),
    "utf8",
  );

  for (const forbidden of [
    "normalPoint",
    "deviationPoint",
    "demoAlert",
    "simulateSOS",
    "simulateMesh",
    "Demo Controls",
    "demo-user-ana",
    "contact-mila",
    "source: 'demo",
  ]) {
    assert.equal(
      source.includes(forbidden),
      false,
      `${forbidden} should not be in the web dashboard`,
    );
  }
});

test("web audio listener requests real subscriber tokens and does not start victim audio", () => {
  const source = readFileSync(
    path.resolve("apps/web/features/safety/components/AudioListener.tsx"),
    "utf8",
  );

  assert.equal(source.includes("requestSubscriberToken"), true);
  assert.equal(source.includes("livekit-client"), true);
  assert.equal(source.includes("audio-started"), false);
  assert.equal(source.includes("publisher-token"), false);
});

test("mobile mesh does not default to mock transport outside explicit demo mode", () => {
  const source = readFileSync(
    path.resolve("apps/mobile/src/safety/mesh/MeshService.ts"),
    "utf8",
  );
  assert.equal(
    source.includes(
      "constructor(private transport: MeshTransport = new MockMeshTransport())",
    ),
    false,
  );
  assert.equal(
    source.includes('EXPO_PUBLIC_SAFETY_MESH_TRANSPORT === "mock"'),
    true,
  );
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

test("mobile tap-pattern trigger matches only full timing sequence and enforces cooldown", () => {
  const { TapPatternTrigger, scorePatternMatch } = loadTsModule(
    "apps/mobile/src/safety/triggers/TapPatternTrigger.ts",
  );
  let matches = 0;
  const trigger = new TapPatternTrigger(() => {
    matches += 1;
  });

  assert.throws(() => trigger.record([100]), /at least three taps/);
  assert.equal(
    scorePatternMatch([180, 181, 179], [180, 180, 180]).matched,
    true,
  );
  assert.equal(
    scorePatternMatch([180, 400, 180], [180, 180, 180]).matched,
    false,
  );

  trigger.setArmed(true);
  const times = [1_000, 1_180, 1_360, 1_540, 2_060, 2_480, 2_900];
  for (const timestamp of times.slice(0, -1)) {
    assert.equal(
      trigger.handleSample({ x: 2.6, y: 0, z: 0 }, timestamp),
      false,
    );
  }
  assert.equal(
    trigger.handleSample({ x: 2.6, y: 0, z: 0 }, times.at(-1)),
    true,
  );
  assert.equal(matches, 1);
  assert.equal(trigger.handleSample({ x: 2.6, y: 0, z: 0 }, 3_000), false);
  assert.equal(trigger.getStatus(), "cooldown");
});

test("mobile volume, shortcut, watch, voice, and hidden gesture triggers reject edge cases", async () => {
  const { VolumeButtonTrigger } = loadTsModule(
    "apps/mobile/src/safety/triggers/VolumeButtonTrigger.ts",
  );
  const { ShortcutDeepLinkTrigger } = loadTsModule(
    "apps/mobile/src/safety/triggers/ShortcutDeepLinkTrigger.ts",
    {
      "react-native": {
        NativeModules: {},
        Platform: { OS: "ios" },
      },
    },
  );
  const { WatchTrigger } = loadTsModule(
    "apps/mobile/src/safety/triggers/WatchTrigger.ts",
  );
  const { VoicePhraseTrigger } = loadTsModule(
    "apps/mobile/src/safety/triggers/VoicePhraseTrigger.ts",
  );
  const { HiddenGestureTrigger } = loadTsModule(
    "apps/mobile/src/safety/triggers/HiddenGestureTrigger.ts",
  );

  let volumeMatches = 0;
  const volume = new VolumeButtonTrigger(() => {
    volumeMatches += 1;
  });
  await volume.setArmed(true);
  assert.equal(volume.recordPress(1_000), false);
  assert.equal(volume.recordPress(1_250), false);
  assert.equal(volume.recordPress(1_500), true);
  assert.equal(volumeMatches, 1);
  assert.equal(volume.recordPress(1_600), false);
  assert.equal(volume.getStatus(), "cooldown");

  const slowVolume = new VolumeButtonTrigger();
  await slowVolume.setArmed(true);
  slowVolume.configure({ windowMs: 500 });
  assert.equal(slowVolume.recordPress(1_000), false);
  assert.equal(slowVolume.recordPress(1_800), false);
  assert.equal(slowVolume.recordPress(2_600), false);

  let shortcuts = 0;
  const shortcut = new ShortcutDeepLinkTrigger(() => {
    shortcuts += 1;
  });
  assert.equal(
    await shortcut.handleDeepLink("safewalk://sos?action=action_button&id=abc"),
    true,
  );
  assert.equal(
    await shortcut.handleDeepLink("safewalk://sos?action=action_button&id=abc"),
    false,
  );
  assert.equal(
    await shortcut.handleDeepLink(
      "com.kadirmetin.locatr://sos?action=action_button&id=legacy",
    ),
    true,
  );
  assert.equal(
    await shortcut.handleDeepLink(
      "https://example.com/sos?action=action_button",
    ),
    false,
  );
  assert.equal(shortcuts, 2);
  assert.equal(await shortcut.pollPendingNativeTrigger(), null);
  assert.equal(shortcut.getStatus(), "not_configured");

  const clearedNativeTriggers = [];
  const { ShortcutDeepLinkTrigger: NativeShortcutDeepLinkTrigger } =
    loadTsModule("apps/mobile/src/safety/triggers/ShortcutDeepLinkTrigger.ts", {
      "react-native": {
        NativeModules: {
          NativeSafetyIntent: {
            async getPendingTrigger() {
              return JSON.stringify({
                id: "native-action-1",
                kind: "action_button",
                reason: "action_button",
                createdAt: now,
              });
            },
            async clearPendingTrigger(id) {
              clearedNativeTriggers.push(id);
              return true;
            },
          },
        },
        Platform: { OS: "ios" },
      },
    });
  const nativeShortcut = new NativeShortcutDeepLinkTrigger(() => {
    shortcuts += 1;
  });
  assert.equal(
    (await nativeShortcut.pollPendingNativeTrigger()).id,
    "native-action-1",
  );
  assert.equal(await nativeShortcut.pollPendingNativeTrigger(), null);
  assert.deepEqual(clearedNativeTriggers, [
    "native-action-1",
    "native-action-1",
  ]);
  assert.equal(shortcuts, 3);

  let watchSos = 0;
  let watchCheckIn = 0;
  const watch = new WatchTrigger({
    onSOS: () => {
      watchSos += 1;
    },
    onCheckIn: () => {
      watchCheckIn += 1;
    },
  });
  const watchMessage = {
    type: "SOS",
    reason: "apple_watch",
    createdAt: now,
    watchMessageId: "watch-1",
  };
  assert.equal(await watch.handleMessage(watchMessage), true);
  assert.equal(await watch.handleMessage(watchMessage), false);
  assert.equal(
    await watch.handleMessage({
      type: "CHECK_IN",
      reason: "apple_watch",
      createdAt: now,
      watchMessageId: "watch-2",
    }),
    false,
  );
  assert.equal(watchSos, 1);
  assert.equal(watchCheckIn, 1);

  delete process.env.EXPO_PUBLIC_PICOVOICE_ACCESS_KEY;
  let voiceDetections = 0;
  const voice = new VoicePhraseTrigger(() => {
    voiceDetections += 1;
  });
  await assert.rejects(() => voice.start(), /PICOVOICE_ACCESS_KEY/);
  assert.equal(voice.getStatus(), "error");
  assert.equal(voice.simulatePhrase("blue umbrella"), true);
  assert.equal(voice.simulatePhrase("wrong phrase"), false);
  assert.equal(voiceDetections, 1);

  const hidden = new HiddenGestureTrigger();
  for (let index = 0; index < 6; index += 1) {
    assert.equal(hidden.recordTitleTap(10_000 + index * 100), false);
  }
  assert.equal(hidden.recordTitleTap(10_600), true);
  assert.equal(hidden.recordTitleTap(13_000), false);
  assert.equal(hidden.isCompassLongPress(2_999), false);
  assert.equal(hidden.isCompassLongPress(3_000), true);
});

test("mobile offline SMS fallback uses configured contacts and composes actionable real messages", () => {
  const offlineCoordinatorSource = readFileSync(
    path.resolve("apps/mobile/src/safety/offline/OfflineSosCoordinator.ts"),
    "utf8",
  );
  assert.equal(
    offlineCoordinatorSource.includes("safeContactPhones: []"),
    false,
  );
  assert.equal(
    offlineCoordinatorSource.includes("configuredSafeContactPhones()"),
    true,
  );

  const { SmsFallbackService } = loadTsModule(
    "apps/mobile/src/safety/offline/SmsFallbackService.ts",
    {
      "react-native": {
        NativeModules: {},
        Platform: { OS: "ios" },
      },
    },
  );
  const service = new SmsFallbackService();
  const message = service.composeMessage({
    userDisplayName: "Ana",
    alertId: "alert-sms-real",
    reason: "voice_phrase",
    location: point({ lat: 44.8218, lon: 20.4798, accuracyMeters: 22 }),
  });
  assert.match(message, /SOS from Ana/);
  assert.match(message, /Reason: voice phrase/);
  assert.match(message, /https:\/\/maps\.google\.com\/\?q=44\.8218,20\.4798/);
  assert.match(message, /Accuracy: 22m/);
  assert.match(message, /Alert ID: alert-sms-real/);
  assert.equal(message.length <= 480, true);
});

test("mobile trigger registry records voice setup failures instead of creating unhandled rejections", () => {
  const source = readFileSync(
    path.resolve("apps/mobile/src/safety/triggers/TriggerRegistry.ts"),
    "utf8",
  );
  assert.equal(source.includes("this.voicePhrase.start();"), false);
  assert.equal(source.includes(".catch((error: unknown)"), true);
  assert.equal(source.includes("voicePhraseError"), true);
});

test("mobile action-button deep links are wired into the real app shell", async () => {
  const providerSource = readFileSync(
    path.resolve("apps/mobile/app/providers.tsx"),
    "utf8",
  );
  assert.match(providerSource, /SafetyDeepLinkHandler/);

  const handlerSource = readFileSync(
    path.resolve("apps/mobile/src/safety/triggers/SafetyDeepLinkHandler.tsx"),
    "utf8",
  );
  assert.match(handlerSource, /Linking\.getInitialURL/);
  assert.match(handlerSource, /Linking\.addEventListener\("url"/);
  assert.match(handlerSource, /AppState\.addEventListener/);
  assert.match(handlerSource, /pollPendingNativeTrigger/);
  assert.match(
    handlerSource,
    /triggerRegistry\.shortcut\s*\.\s*handleDeepLink/,
  );

  for (const routeFile of [
    "apps/mobile/app/sos.tsx",
    "apps/mobile/app/safety/sos.tsx",
  ]) {
    const routeSource = readFileSync(path.resolve(routeFile), "utf8");
    assert.match(routeSource, /Redirect/);
    assert.match(routeSource, /\/\(app\)\/home/);
  }

  const appConfigSource = readFileSync(
    path.resolve("apps/mobile/app.config.ts"),
    "utf8",
  );
  assert.match(appConfigSource, /"safewalk"/);

  const iosPlistSource = readFileSync(
    path.resolve("apps/mobile/ios/Locatr/Info.plist"),
    "utf8",
  );
  assert.match(iosPlistSource, /<string>safewalk<\/string>/);

  const startedReasons = [];
  const { ShortcutDeepLinkTrigger } = loadTsModule(
    "apps/mobile/src/safety/triggers/ShortcutDeepLinkTrigger.ts",
    {
      "react-native": {
        NativeModules: {},
        Platform: { OS: "ios" },
      },
    },
  );
  const { TriggerRegistry } = loadTsModule(
    "apps/mobile/src/safety/triggers/TriggerRegistry.ts",
    {
      "../alerts/AlertStateMachine": {
        alertStateMachine: {
          startSOS: async (reason) => {
            startedReasons.push(reason);
            return { reason };
          },
        },
      },
      "./ShortcutDeepLinkTrigger": { ShortcutDeepLinkTrigger },
      "./TapPatternTrigger": { TapPatternTrigger: class TapPatternTrigger {} },
      "./VolumeButtonTrigger": {
        VolumeButtonTrigger: class VolumeButtonTrigger {},
      },
      "./VoicePhraseTrigger": {
        VoicePhraseTrigger: class VoicePhraseTrigger {
          async start() {
            throw new Error("voice unavailable");
          }
          stop() {}
          isArmed() {
            return false;
          }
        },
      },
      "./WatchTrigger": { WatchTrigger: class WatchTrigger {} },
    },
  );

  const registry = new TriggerRegistry();
  assert.equal(await registry.trigger("tap_pattern"), null);
  assert.deepEqual(startedReasons, []);
  await registry.shortcut.handleDeepLink(
    "safewalk://sos?action=action_button&id=from-real-app-shell",
  );
  assert.deepEqual(startedReasons, ["action_button"]);
  await registry.trigger("apple_watch");
  assert.deepEqual(startedReasons, ["action_button", "apple_watch"]);
});

test("shared delivery channel types do not expose fake police or mock provider channels", () => {
  for (const file of [
    "apps/server/src/modules/safety/safety.types.ts",
    "apps/mobile/src/safety/types.ts",
    "apps/web/lib/safety/types.ts",
    "apps/web/features/safety/components/SafetyDashboard.tsx",
  ]) {
    const source = readFileSync(path.resolve(file), "utf8");
    assert.equal(
      source.includes("mock_police"),
      false,
      `${file} still contains mock_police`,
    );
  }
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
