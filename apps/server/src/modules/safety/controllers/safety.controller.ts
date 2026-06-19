import { Request, Response } from "express";
import { Server as SocketIOServer } from "socket.io";
import { z } from "zod";

import { HTTPSTATUS } from "../../../configs/http.config";
import { asyncHandler } from "../../../middlewares/asyncHandler";
import {
  LocationRequestRecord,
  MeshEnvelope,
  SafetyAlert,
  SafetyLocationPoint,
  TriggerReason,
} from "../safety.types";
import {
  AnomalyService,
  demoRouteProfile,
  isValidCoordinate,
} from "../services/AnomalyService";
import { DeliveryGateway } from "../services/DeliveryGateway";
import { LiveKitTokenService } from "../services/LiveKitTokenService";
import { safetyStore } from "../services/SafetyStore";

const demoUserId = process.env.SAFETY_DEMO_USER_ID || "demo-user-ana";
const demoUserDisplayName = process.env.SAFETY_DEMO_USER_NAME || "Ana";

const locationSchema = z.object({
  id: z.string().min(1).optional(),
  userId: z.string().min(1).default(demoUserId),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  accuracyMeters: z.number().positive().max(100_000).nullish(),
  altitudeMeters: z.number().nullish(),
  speedMps: z.number().nullish(),
  headingDeg: z.number().nullish(),
  batteryPct: z.number().min(0).max(100).nullish(),
  networkState: z
    .enum(["online", "offline", "poor", "mesh_only", "unknown"])
    .default("unknown"),
  source: z
    .enum([
      "periodic",
      "fresh_request",
      "sos",
      "anomaly",
      "mesh",
      "watch",
      "manual",
      "demo",
      "demo_normal",
      "demo_deviation",
      "mesh_relay",
    ])
    .default("manual"),
  mode: z
    .enum([
      "demo_fast",
      "sparse_normal",
      "battery_saver",
      "sos_active",
      "stationary",
      "mesh_only",
      "stopped",
    ])
    .default("sparse_normal"),
  createdAt: z.string().datetime().optional(),
});

const alertSchema = z.object({
  id: z.string().min(1).optional(),
  userId: z.string().min(1).default(demoUserId),
  userDisplayName: z.string().min(1).default(demoUserDisplayName),
  severity: z.enum(["warning", "sos"]),
  status: z
    .enum(["idle", "warning", "sos_active", "resolved", "cancelled"])
    .optional(),
  reason: z.string().min(1),
  location: locationSchema.nullish(),
  sourceTransport: z.enum(["backend", "mesh", "local"]).default("backend"),
  createdAt: z.string().datetime().optional(),
  metadata: z.record(z.unknown()).optional(),
});

const locationRequestCreateSchema = z.object({
  targetUserId: z.string().min(1).default(demoUserId),
  requesterContactId: z.string().min(1),
  requesterUserId: z.string().optional(),
});

const meshEnvelopeSchema = z.object({
  protocolVersion: z.literal("safewalk.mesh.v1"),
  id: z.string().min(1),
  originUserId: z.string().min(1),
  alertId: z.string().optional(),
  kind: z.enum(["sos", "warning", "location_point", "ack", "relay_ping"]),
  priority: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  hopLimit: z.number().int().min(0).max(10),
  hopCount: z.number().int().min(0).max(10),
  payload: z.object({
    userDisplayName: z.string().optional(),
    lat: z.number().min(-90).max(90).optional(),
    lon: z.number().min(-180).max(180).optional(),
    accuracyMeters: z.number().positive().optional(),
    reason: z.string().optional(),
    message: z.string().optional(),
    batteryPct: z.number().min(0).max(100).optional(),
    lastKnownLocationCreatedAt: z.string().optional(),
  }),
  signature: z.string().optional(),
  relayPath: z.array(z.string()).optional(),
});

function httpStatus(error: unknown, fallback = HTTPSTATUS.BAD_REQUEST) {
  return typeof error === "object" && error && "status" in error
    ? Number((error as { status: number }).status)
    : fallback;
}

function makeAudioPolicy(alertId: string) {
  return {
    alertId,
    accessMode: "victim_started_one_way" as const,
    safeContactCanListen: true,
    safeContactCanSpeak: false,
    safeContactCanStartMicrophone: false,
    startsOnlyAfterSos: true,
  };
}

function normalizeLocation(
  input: z.infer<typeof locationSchema>,
): SafetyLocationPoint {
  return {
    ...input,
    id: input.id ?? `loc-${Date.now()}`,
    userId: input.userId,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
}

function normalizeAlert(input: z.infer<typeof alertSchema>): SafetyAlert {
  const id = input.id ?? `alert-${Date.now()}`;
  const severity = input.severity;
  return {
    id,
    userId: input.userId,
    userDisplayName: input.userDisplayName,
    severity,
    status: input.status ?? (severity === "warning" ? "warning" : "sos_active"),
    reason: input.reason as TriggerReason,
    location: input.location ? normalizeLocation(input.location) : null,
    sourceTransport: input.sourceTransport,
    createdAt: input.createdAt ?? new Date().toISOString(),
    audioStatus: "idle",
    audioPolicy: makeAudioPolicy(id),
    deliveryAttempts: [],
    metadata: input.metadata,
  };
}

export class SafetyController {
  constructor(
    private io: SocketIOServer,
    private deliveryGateway: DeliveryGateway,
    private anomalyService: AnomalyService,
    private livekitTokenService: LiveKitTokenService,
  ) {}

  getState = asyncHandler(async (_req: Request, res: Response) => {
    await safetyStore.load();
    if (!safetyStore.routeProfile) {
      safetyStore.routeProfile = demoRouteProfile;
      await safetyStore.persist();
    }
    return res.status(HTTPSTATUS.OK).json(safetyStore.snapshot());
  });

  postLocation = asyncHandler(async (req: Request, res: Response) => {
    const point = normalizeLocation(locationSchema.parse(req.body));
    const savedPoint = await safetyStore.saveLocation(point);
    this.io.emit("location:updated", savedPoint);
    this.io.emit("safety:location", savedPoint);
    return res.status(HTTPSTATUS.CREATED).json({
      ok: true,
      locationPointId: savedPoint.id,
      serverReceivedAt: savedPoint.uploadedAt,
      point: savedPoint,
    });
  });

  latestLocation = asyncHandler(async (req: Request, res: Response) => {
    await safetyStore.load();
    const latest = safetyStore.latestLocation(req.params.userId);
    if (!latest) {
      return res.status(HTTPSTATUS.NOT_FOUND).json({ error: "NO_LOCATION" });
    }
    return res.status(HTTPSTATUS.OK).json({ location: latest });
  });

  requestLocation = asyncHandler(async (req: Request, res: Response) => {
    await safetyStore.load();
    const input = locationRequestCreateSchema.parse(req.body);
    const contact = safetyStore.findSafeContact(
      input.targetUserId,
      input.requesterContactId,
    );
    if (!contact || !contact.permissions.canRequestLocation) {
      return res
        .status(HTTPSTATUS.FORBIDDEN)
        .json({ error: "CONTACT_NOT_AUTHORIZED" });
    }

    const latestLocation = safetyStore.latestLocation(input.targetUserId);
    const now = Date.now();
    const ttlSeconds = Number(
      process.env.SAFETY_LOCATION_REQUEST_TTL_SECONDS || 60,
    );
    const request: LocationRequestRecord = {
      id: `locreq-${now}`,
      requesterContactId: input.requesterContactId,
      requesterUserId: input.requesterUserId,
      targetUserId: input.targetUserId,
      status: "pending",
      transport:
        process.env.SAFETY_ENABLE_PUSH_LOCATION_REQUEST === "true"
          ? "socket_and_push"
          : "socket",
      latestLocationPointIdAtRequest: latestLocation?.id ?? null,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ttlSeconds * 1000).toISOString(),
    };
    await safetyStore.upsertLocationRequest(request);

    const payload = {
      requestId: request.id,
      requesterContactId: request.requesterContactId,
      expiresAt: request.expiresAt,
    };
    this.io
      .to(`user:${input.targetUserId}:mobile`)
      .emit("location:request", payload);
    this.io.emit("location:request", payload);
    this.io.emit("location-request:created", request);
    return res.status(HTTPSTATUS.ACCEPTED).json({
      ok: true,
      request,
      lastKnownLocation: latestLocation,
    });
  });

  getLocationRequest = asyncHandler(async (req: Request, res: Response) => {
    await safetyStore.load();
    const request = safetyStore.findLocationRequest(req.params.requestId);
    if (!request) {
      return res
        .status(HTTPSTATUS.NOT_FOUND)
        .json({ error: "REQUEST_NOT_FOUND" });
    }
    return res.status(HTTPSTATUS.OK).json({ request });
  });

  fulfillLocationRequest = asyncHandler(async (req: Request, res: Response) => {
    await safetyStore.load();
    const requestId = req.params.requestId ?? req.body.requestId;
    const locationPointId = req.body.locationPointId ?? req.body.pointId;
    const request = safetyStore.findLocationRequest(requestId);
    if (!request) {
      return res
        .status(HTTPSTATUS.NOT_FOUND)
        .json({ error: "REQUEST_NOT_FOUND" });
    }
    if (request.status === "fulfilled") {
      return res.status(HTTPSTATUS.OK).json({ ok: true, request });
    }
    if (new Date(request.expiresAt).getTime() < Date.now()) {
      const expired = {
        ...request,
        status: "expired" as const,
        expiredAt: new Date().toISOString(),
      };
      await safetyStore.upsertLocationRequest(expired);
      this.io.emit("location-request:expired", expired);
      return res
        .status(HTTPSTATUS.CONFLICT)
        .json({ error: "REQUEST_EXPIRED", request: expired });
    }

    const point = safetyStore.locations.find(
      (item) =>
        item.id === locationPointId && item.userId === request.targetUserId,
    );
    if (!point) {
      return res
        .status(HTTPSTATUS.BAD_REQUEST)
        .json({ error: "LOCATION_POINT_NOT_FOUND" });
    }

    const fulfilled = {
      ...request,
      status: "fulfilled" as const,
      fulfilledLocationPointId: locationPointId,
      fulfilledAt: new Date().toISOString(),
    };
    await safetyStore.upsertLocationRequest(fulfilled);
    this.io.emit("location-request:fulfilled", fulfilled);
    return res.status(HTTPSTATUS.OK).json({ ok: true, request: fulfilled });
  });

  failLocationRequest = asyncHandler(async (req: Request, res: Response) => {
    await safetyStore.load();
    const request = safetyStore.findLocationRequest(req.params.requestId);
    if (!request) {
      return res
        .status(HTTPSTATUS.NOT_FOUND)
        .json({ error: "REQUEST_NOT_FOUND" });
    }
    const failed = {
      ...request,
      status: "failed" as const,
      failureReason: String(req.body.failureReason || "UNKNOWN"),
    };
    await safetyStore.upsertLocationRequest(failed);
    this.io.emit("location-request:failed", failed);
    return res.status(HTTPSTATUS.OK).json({ ok: true, request: failed });
  });

  cancelLocationRequest = asyncHandler(async (req: Request, res: Response) => {
    await safetyStore.load();
    const request = safetyStore.findLocationRequest(req.params.requestId);
    if (!request) {
      return res
        .status(HTTPSTATUS.NOT_FOUND)
        .json({ error: "REQUEST_NOT_FOUND" });
    }
    const cancelled = {
      ...request,
      status: "cancelled" as const,
      cancelledAt: new Date().toISOString(),
    };
    await safetyStore.upsertLocationRequest(cancelled);
    this.io.emit("location-request:cancelled", cancelled);
    return res.status(HTTPSTATUS.OK).json({ ok: true, request: cancelled });
  });

  expireLocationRequests = asyncHandler(
    async (_req: Request, res: Response) => {
      await safetyStore.load();
      const expired: LocationRequestRecord[] = [];
      for (const request of safetyStore.requests) {
        if (
          request.status === "pending" &&
          new Date(request.expiresAt).getTime() < Date.now()
        ) {
          const next = {
            ...request,
            status: "expired" as const,
            expiredAt: new Date().toISOString(),
          };
          expired.push(next);
          await safetyStore.upsertLocationRequest(next);
          this.io.emit("location-request:expired", next);
        }
      }
      return res.status(HTTPSTATUS.OK).json({ ok: true, expired });
    },
  );

  createAlert = asyncHandler(async (req: Request, res: Response) => {
    const input = alertSchema.parse(req.body);
    const alert = normalizeAlert({ ...input, sourceTransport: "backend" });
    const delivered = await this.deliveryGateway.fanOutAlert(alert);
    await safetyStore.upsertAlert(delivered);
    return res.status(HTTPSTATUS.CREATED).json({ alert: delivered });
  });

  resolveAlert = asyncHandler(async (req: Request, res: Response) => {
    await safetyStore.load();
    const alert = safetyStore.findAlert(req.params.alertId);
    if (!alert) {
      return res
        .status(HTTPSTATUS.NOT_FOUND)
        .json({ error: "ALERT_NOT_FOUND" });
    }
    const resolved = {
      ...alert,
      status: "resolved" as const,
      resolvedAt: new Date().toISOString(),
      audioStatus: "stopped" as const,
    };
    await safetyStore.upsertAlert(resolved);
    this.io.emit("safety:alert", resolved);
    this.io.emit("alert:audio-ended", { alertId: resolved.id });
    return res.status(HTTPSTATUS.OK).json({ alert: resolved });
  });

  acknowledgeAlert = asyncHandler(async (req: Request, res: Response) => {
    await safetyStore.load();
    const alert = safetyStore.findAlert(req.params.alertId);
    if (!alert) {
      return res
        .status(HTTPSTATUS.NOT_FOUND)
        .json({ error: "ALERT_NOT_FOUND" });
    }
    const acknowledgedAt = new Date().toISOString();
    const acknowledged = {
      ...alert,
      acknowledgedAt,
      deliveryAttempts: alert.deliveryAttempts.map((attempt) => ({
        ...attempt,
        status: "acknowledged" as const,
        updatedAt: acknowledgedAt,
      })),
    };
    await safetyStore.upsertAlert(acknowledged);
    this.io.emit("alert:acknowledged", acknowledged);
    return res.status(HTTPSTATUS.OK).json({ alert: acknowledged });
  });

  evaluateAnomaly = asyncHandler(async (req: Request, res: Response) => {
    const point = normalizeLocation(locationSchema.parse(req.body));
    const decision = this.anomalyService.evaluate(point);
    if (decision.action === "warning") {
      const warning = normalizeAlert({
        userId: point.userId,
        userDisplayName: demoUserDisplayName,
        severity: "warning",
        reason: "route_anomaly",
        location: point,
        sourceTransport: "backend",
        metadata: { anomalyScore: decision.score },
      });
      const delivered = await this.deliveryGateway.fanOutAlert(warning);
      await safetyStore.upsertAlert(delivered);
      decision.alert = delivered;
    }
    this.io.emit("safety:anomaly", decision);
    return res.status(HTTPSTATUS.OK).json({ ok: true, decision });
  });

  trainAnomaly = asyncHandler(async (req: Request, res: Response) => {
    const samples = z.array(locationSchema).parse(req.body.samples ?? []);
    const profile = await this.anomalyService.trainFromSamples({
      userId: String(req.body.userId || demoUserId),
      profileName: String(req.body.profileName || "Usual route"),
      kind: req.body.kind === "demo" ? "demo" : "custom",
      samples: samples.map(normalizeLocation),
    });
    this.io.emit("safety:route", profile);
    return res.status(HTTPSTATUS.OK).json({ ok: true, profile });
  });

  seedRoute = asyncHandler(async (_req: Request, res: Response) => {
    const routeProfile = await this.anomalyService.seedDemoRoute();
    this.io.emit("safety:route", routeProfile);
    return res.status(HTTPSTATUS.OK).json({ ok: true, routeProfile });
  });

  ingestMesh = asyncHandler(async (req: Request, res: Response) => {
    const envelope = meshEnvelopeSchema.parse(req.body) as MeshEnvelope;
    if (new Date(envelope.expiresAt).getTime() < Date.now()) {
      return res
        .status(HTTPSTATUS.BAD_REQUEST)
        .json({ error: "MESH_ENVELOPE_EXPIRED" });
    }
    const { duplicate } = await safetyStore.saveMeshEnvelope(envelope);
    if (duplicate) {
      return res
        .status(HTTPSTATUS.OK)
        .json({ ok: true, ingested: false, duplicate: true });
    }
    if (envelope.kind !== "sos" && envelope.kind !== "warning") {
      return res.status(HTTPSTATUS.OK).json({ ok: true, ingested: true });
    }

    const point =
      envelope.payload.lat !== undefined &&
      envelope.payload.lon !== undefined &&
      isValidCoordinate(envelope.payload.lat, envelope.payload.lon)
        ? normalizeLocation({
            userId: envelope.originUserId,
            lat: envelope.payload.lat,
            lon: envelope.payload.lon,
            accuracyMeters: envelope.payload.accuracyMeters,
            batteryPct: envelope.payload.batteryPct,
            networkState: "mesh_only",
            source: "mesh",
            mode: "mesh_only",
            createdAt:
              envelope.payload.lastKnownLocationCreatedAt ?? envelope.createdAt,
          })
        : null;
    const alert = normalizeAlert({
      id: envelope.alertId,
      userId: envelope.originUserId,
      userDisplayName: envelope.payload.userDisplayName || demoUserDisplayName,
      severity: envelope.kind === "warning" ? "warning" : "sos",
      status: envelope.kind === "warning" ? "warning" : "sos_active",
      reason: envelope.payload.reason || "mesh_relay_test",
      location: point,
      sourceTransport: "mesh",
      metadata: {
        meshEnvelopeId: envelope.id,
        hopCount: envelope.hopCount,
        relayPath: envelope.relayPath,
      },
    });
    alert.deliveryAttempts.push({
      id: `${alert.id}-mesh-${Date.now()}`,
      alertId: alert.id,
      channel: "mesh",
      status: "delivered",
      detail: `Mesh relay ingested after ${envelope.hopCount} hop(s)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const delivered = await this.deliveryGateway.fanOutAlert(alert);
    await safetyStore.upsertAlert(delivered);
    this.io.emit("alert:mesh-relayed", { envelope, alert: delivered });
    this.io.emit("safety:mesh", envelope);
    return res
      .status(HTTPSTATUS.CREATED)
      .json({ ok: true, ingested: true, alert: delivered });
  });

  audioStarted = asyncHandler(async (req: Request, res: Response) => {
    await safetyStore.load();
    const alert = safetyStore.findAlert(req.params.alertId);
    if (!alert) {
      return res
        .status(HTTPSTATUS.NOT_FOUND)
        .json({ error: "ALERT_NOT_FOUND" });
    }
    if (alert.severity !== "sos" || alert.status !== "sos_active") {
      return res.status(HTTPSTATUS.CONFLICT).json({ error: "SOS_NOT_ACTIVE" });
    }
    const next = {
      ...alert,
      audioStatus: "streaming" as const,
      audioRoomName: this.livekitTokenService.getAudioRoomName(alert.id),
    };
    await safetyStore.upsertAlert(next);
    this.io.emit("alert:audio-started", {
      alertId: next.id,
      roomName: next.audioRoomName,
      status: next.audioStatus,
      updatedAt: new Date().toISOString(),
    });
    this.io.emit("safety:audio", {
      alertId: next.id,
      status: next.audioStatus,
    });
    return res.status(HTTPSTATUS.OK).json({ ok: true, alert: next });
  });

  audioEnded = asyncHandler(async (req: Request, res: Response) => {
    await safetyStore.load();
    const alert = safetyStore.findAlert(req.params.alertId);
    if (!alert) {
      return res
        .status(HTTPSTATUS.NOT_FOUND)
        .json({ error: "ALERT_NOT_FOUND" });
    }
    const next = { ...alert, audioStatus: "stopped" as const };
    await safetyStore.upsertAlert(next);
    this.io.emit("alert:audio-ended", { alertId: next.id });
    return res.status(HTTPSTATUS.OK).json({ ok: true, alert: next });
  });

  uploadAudioChunk = asyncHandler(async (req: Request, res: Response) => {
    const chunk = {
      id: String(req.body.id || `audio-${req.params.alertId}-${Date.now()}`),
      alertId: req.params.alertId,
      localUri: String(req.body.localUri || "uploaded://metadata-only"),
      durationSeconds: Number(req.body.durationSeconds || 15),
      sizeBytes: req.body.sizeBytes ? Number(req.body.sizeBytes) : undefined,
      status: "uploaded" as const,
      createdAt: String(req.body.createdAt || new Date().toISOString()),
      uploadedAt: new Date().toISOString(),
    };
    await safetyStore.saveAudioChunk(chunk);
    return res.status(HTTPSTATUS.CREATED).json({ ok: true, chunk });
  });

  publisherToken = asyncHandler(async (req: Request, res: Response) => {
    await safetyStore.load();
    try {
      const alert = safetyStore.findAlert(req.params.alertId);
      const token = await this.livekitTokenService.createPublisherToken(
        alert,
        String(req.body.userId || demoUserId),
      );
      return res.status(HTTPSTATUS.OK).json(token);
    } catch (error) {
      return res
        .status(httpStatus(error, HTTPSTATUS.SERVICE_UNAVAILABLE))
        .json({
          error: error instanceof Error ? error.message : "LIVEKIT_ERROR",
        });
    }
  });

  subscriberToken = asyncHandler(async (req: Request, res: Response) => {
    await safetyStore.load();
    try {
      const alert = safetyStore.findAlert(req.params.alertId);
      const contactId = String(
        req.body.contactId ||
          process.env.SAFETY_DEMO_CONTACT_ID ||
          "contact-mila",
      );
      const contact = alert
        ? safetyStore.findSafeContact(alert.userId, contactId)
        : null;
      const token = await this.livekitTokenService.createSubscriberToken(
        alert,
        contact,
      );
      return res.status(HTTPSTATUS.OK).json(token);
    } catch (error) {
      return res.status(httpStatus(error, HTTPSTATUS.FORBIDDEN)).json({
        error: error instanceof Error ? error.message : "LIVEKIT_ERROR",
      });
    }
  });
}
