import { Request, Response } from "express";
import { Server as SocketIOServer } from "socket.io";

import { HTTPSTATUS } from "../../../configs/http.config";
import { asyncHandler } from "../../../middlewares/asyncHandler";
import { SafetyAlert, SafetyLocationPoint } from "../safety.types";
import { AnomalyService } from "../services/AnomalyService";
import { DeliveryGateway } from "../services/DeliveryGateway";
import { LiveKitTokenService } from "../services/LiveKitTokenService";
import { safetyStore } from "../services/SafetyStore";

export class SafetyController {
  constructor(
    private io: SocketIOServer,
    private deliveryGateway: DeliveryGateway,
    private anomalyService: AnomalyService,
    private livekitTokenService: LiveKitTokenService,
  ) {}

  getState = asyncHandler(async (_req: Request, res: Response) => {
    return res.status(HTTPSTATUS.OK).json({
      locations: safetyStore.locations,
      latestLocation: safetyStore.latestLocation(),
      alerts: safetyStore.alerts,
      requests: safetyStore.requests,
      routeProfile:
        safetyStore.routeProfile ?? this.anomalyService.seedDemoRoute(),
      meshEnvelopes: safetyStore.meshEnvelopes,
    });
  });

  postLocation = asyncHandler(async (req: Request, res: Response) => {
    const point = {
      id: req.body.id ?? `loc-${Date.now()}`,
      createdAt: req.body.createdAt ?? new Date().toISOString(),
      ...req.body,
    } as SafetyLocationPoint;
    safetyStore.locations.unshift(point);
    this.io.emit("safety:location", point);
    return res.status(HTTPSTATUS.CREATED).json({ point });
  });

  requestLocation = asyncHandler(async (req: Request, res: Response) => {
    const now = Date.now();
    const request = {
      id: `locreq-${now}`,
      requesterContactId: req.body.requesterContactId ?? "contact-demo",
      targetUserId: req.body.targetUserId ?? "demo-user-ana",
      status: "pending" as const,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 2 * 60_000).toISOString(),
    };
    safetyStore.requests.unshift(request);
    this.io.emit("location:request", { requestId: request.id });
    this.io.emit("request_current_location", { requestId: request.id });
    return res.status(HTTPSTATUS.ACCEPTED).json({ request });
  });

  fulfillLocationRequest = asyncHandler(async (req: Request, res: Response) => {
    const request = safetyStore.requests.find(
      (item) => item.id === req.body.requestId,
    );
    if (request) {
      request.status = "fulfilled";
      request.pointId = req.body.pointId;
    }
    this.io.emit("safety:location-request", request);
    return res.status(HTTPSTATUS.OK).json({ ok: true, request });
  });

  createAlert = asyncHandler(async (req: Request, res: Response) => {
    const input = req.body as SafetyAlert;
    const alert: SafetyAlert = {
      ...input,
      id: input.id ?? `alert-${Date.now()}`,
      sourceTransport: input.sourceTransport === "mesh" ? "mesh" : "backend",
      createdAt: input.createdAt ?? new Date().toISOString(),
      deliveryAttempts: input.deliveryAttempts ?? [],
    };
    const delivered = await this.deliveryGateway.fanOutAlert(alert);
    safetyStore.upsertAlert(delivered);
    return res.status(HTTPSTATUS.CREATED).json({ alert: delivered });
  });

  resolveAlert = asyncHandler(async (req: Request, res: Response) => {
    const alert = safetyStore.alerts.find(
      (item) => item.id === req.params.alertId,
    );
    if (alert) {
      alert.status = "resolved";
      alert.resolvedAt = new Date().toISOString();
      this.io.emit("safety:alert", alert);
    }
    return res.status(HTTPSTATUS.OK).json({ alert });
  });

  evaluateAnomaly = asyncHandler(async (req: Request, res: Response) => {
    const point = req.body as SafetyLocationPoint;
    const result = this.anomalyService.evaluate(point);
    if (result.shouldWarn) {
      const alert = await this.deliveryGateway.fanOutAlert({
        id: `warning-${Date.now()}`,
        severity: "warning",
        status: "warning",
        reason: "route_anomaly",
        location: point,
        sourceTransport: "backend",
        createdAt: new Date().toISOString(),
        deliveryAttempts: [],
      });
      safetyStore.upsertAlert(alert);
    }
    this.io.emit("safety:anomaly", result);
    return res.status(HTTPSTATUS.OK).json(result);
  });

  seedRoute = asyncHandler(async (_req: Request, res: Response) => {
    const routeProfile = this.anomalyService.seedDemoRoute();
    this.io.emit("safety:route", routeProfile);
    return res.status(HTTPSTATUS.OK).json({ routeProfile });
  });

  ingestMesh = asyncHandler(async (req: Request, res: Response) => {
    const envelope = req.body;
    safetyStore.meshEnvelopes.unshift(envelope);
    const alert = await this.deliveryGateway.fanOutAlert({
      ...envelope.payload,
      sourceTransport: "mesh",
      deliveryAttempts: [
        {
          id: `${envelope.alertId}-mesh`,
          channel: "mesh",
          status: "delivered",
          detail: `Relayed by ${envelope.senderDeviceId}`,
          updatedAt: new Date().toISOString(),
        },
      ],
    });
    safetyStore.upsertAlert(alert);
    this.io.emit("safety:mesh", envelope);
    return res.status(HTTPSTATUS.CREATED).json({ alert });
  });

  audioStarted = asyncHandler(async (req: Request, res: Response) => {
    this.io.emit("safety:audio", {
      alertId: req.params.alertId,
      status: "listening_live",
      updatedAt: new Date().toISOString(),
    });
    return res.status(HTTPSTATUS.OK).json({ ok: true });
  });

  publisherToken = asyncHandler(async (req: Request, res: Response) => {
    return res
      .status(HTTPSTATUS.OK)
      .json(this.livekitTokenService.createPublisherToken(req.params.alertId));
  });

  subscriberToken = asyncHandler(async (req: Request, res: Response) => {
    return res
      .status(HTTPSTATUS.OK)
      .json(this.livekitTokenService.createSubscriberToken(req.params.alertId));
  });
}
