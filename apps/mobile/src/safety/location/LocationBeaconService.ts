import * as Location from "expo-location";

import { AlertApi } from "../alerts/AlertApi";
import { locationModeIntervalsMs } from "../config";
import { eventOutbox } from "../db/eventOutbox";
import { LocationMode, LocationSource, SafetyLocationPoint } from "../types";

export class LocationBeaconService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private mode: LocationMode = "sparse_normal";
  private lastPoint: SafetyLocationPoint | null = null;

  async start(mode: LocationMode = "demo_fast") {
    await this.stop();
    this.mode = mode;
    const intervalMs = locationModeIntervalsMs[mode];
    const send = async () => {
      const point = await this.getFreshPoint(mode === "sos_active" ? "sos" : "periodic");
      await this.sendPoint(point);
    };
    await send();
    this.timer = setInterval(send, intervalMs);
  }

  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async getFreshPoint(source: LocationSource): Promise<SafetyLocationPoint> {
    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      id: `loc-${Date.now()}`,
      lat: location.coords.latitude,
      lon: location.coords.longitude,
      accuracyMeters: location.coords.accuracy,
      speedMps: location.coords.speed,
      headingDeg: location.coords.heading,
      batteryPct: null,
      networkState: this.mode === "mesh_only" ? "mesh_only" : "online",
      source,
      createdAt: new Date(location.timestamp).toISOString(),
    };
  }

  async sendPoint(point: SafetyLocationPoint) {
    this.lastPoint = point;
    eventOutbox.add({ kind: "location", payload: point });
    if (this.mode === "mesh_only") return;
    try {
      await AlertApi.postLocation(point);
      eventOutbox.removeById(point.id);
    } catch {
      // Keep queued for the next online flush.
    }
  }

  getLastPoint() {
    return this.lastPoint;
  }
}

export const locationBeaconService = new LocationBeaconService();
