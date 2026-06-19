import {
  LocationRequestRecord,
  MeshEnvelope,
  RouteProfile,
  SafetyAlert,
  SafetyLocationPoint,
} from "../safety.types";

class SafetyStore {
  locations: SafetyLocationPoint[] = [];
  alerts: SafetyAlert[] = [];
  requests: LocationRequestRecord[] = [];
  meshEnvelopes: MeshEnvelope[] = [];
  routeProfile: RouteProfile | null = null;

  upsertAlert(alert: SafetyAlert) {
    const existingIndex = this.alerts.findIndex((item) => item.id === alert.id);
    if (existingIndex >= 0) {
      this.alerts[existingIndex] = alert;
    } else {
      this.alerts.unshift(alert);
    }
    return alert;
  }

  latestLocation() {
    return this.locations[0] ?? null;
  }
}

export const safetyStore = new SafetyStore();
