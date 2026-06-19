import * as Location from "expo-location";

import { AlertApi } from "../alerts/AlertApi";
import { demoUser, locationModeIntervalsMs } from "../config";
import { eventOutbox } from "../db/eventOutbox";
import { LocationMode, LocationSource, SafetyLocationPoint } from "../types";
import { ensureForegroundLocationPermission } from "./locationPermissions";

export class LocationPermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LocationPermissionError";
  }
}

function isValidCoordinate(lat: number, lon: number) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

export class LocationBeaconService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private mode: LocationMode = "stopped";
  private lastPoint: SafetyLocationPoint | null = null;
  private isCapturing = false;
  private consecutiveFailures = 0;

  async start(mode: LocationMode = "demo_fast", overrideIntervalMs?: number) {
    await eventOutbox.hydrate();
    await this.stop();
    this.mode = mode;
    const intervalMs = overrideIntervalMs ?? locationModeIntervalsMs[mode];

    if (mode === "mesh_only" || mode === "stopped" || intervalMs === null) {
      return;
    }

    await this.captureAndSend(mode === "sos_active" ? "sos" : "periodic");
    this.timer = setInterval(() => {
      this.captureAndSend(mode === "sos_active" ? "sos" : "periodic").catch(
        () => {
          this.consecutiveFailures += 1;
        },
      );
    }, intervalMs);
  }

  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.mode = "stopped";
  }

  async setMode(mode: LocationMode) {
    await this.start(mode);
  }

  getMode() {
    return this.mode;
  }

  async getFreshPoint(source: LocationSource): Promise<SafetyLocationPoint> {
    if (this.isCapturing) {
      throw new Error("A location capture is already in progress");
    }
    this.isCapturing = true;
    try {
      const permission = await ensureForegroundLocationPermission();
      if (!permission.foregroundGranted) {
        throw new LocationPermissionError(permission.statusText);
      }

      let location: Location.LocationObject;
      try {
        location = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
      } catch {
        location = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Low,
        });
      }

      if (
        !isValidCoordinate(location.coords.latitude, location.coords.longitude)
      ) {
        throw new Error(
          "Invalid coordinates returned by platform location provider",
        );
      }

      const ageMs = Date.now() - location.timestamp;
      if (ageMs > 10 * 60_000) {
        throw new Error(
          "Platform returned a stale location older than 10 minutes",
        );
      }

      const point: SafetyLocationPoint = {
        id: `loc-${Date.now()}`,
        userId: demoUser.id,
        lat: location.coords.latitude,
        lon: location.coords.longitude,
        accuracyMeters: location.coords.accuracy,
        altitudeMeters: location.coords.altitude,
        speedMps: location.coords.speed,
        headingDeg: location.coords.heading,
        batteryPct: null,
        networkState: this.mode === "mesh_only" ? "mesh_only" : "online",
        source,
        mode: this.mode,
        createdAt: new Date(location.timestamp).toISOString(),
      };
      this.lastPoint = point;
      eventOutbox.add({ kind: "location", payload: point });
      return point;
    } finally {
      this.isCapturing = false;
    }
  }

  async sendPoint(point: SafetyLocationPoint) {
    this.lastPoint = point;
    eventOutbox.add({ kind: "location", payload: point });
    if (this.mode === "mesh_only" || point.mode === "mesh_only") return;

    try {
      await AlertApi.postLocation(point);
      eventOutbox.removeById(point.id);
      this.consecutiveFailures = 0;
    } catch (error) {
      this.consecutiveFailures += 1;
      if (error instanceof Error && error.message.includes("400")) {
        eventOutbox.removeById(point.id);
      }
      throw error;
    }
  }

  async flushQueuedPoints(limit = 50) {
    await eventOutbox.hydrate();
    let failures = 0;
    const queued = eventOutbox
      .byKind("location")
      .map((record) => record.payload)
      .slice(-limit);

    for (const point of queued) {
      if (failures >= 3) break;
      try {
        await this.sendPoint(point);
      } catch {
        failures += 1;
      }
    }
  }

  getLastPoint() {
    return this.lastPoint;
  }

  private async captureAndSend(source: LocationSource) {
    const point = await this.getFreshPoint(source);
    await this.sendPoint(point);
  }
}

export const locationBeaconService = new LocationBeaconService();
