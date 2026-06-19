import { routeStore } from "../db/routeStore";
import { RouteProfile, SafetyLocationPoint } from "../types";
import { pseudoCell } from "./anomalyScoring";

const normalRoute = [
  { lat: 44.8125, lon: 20.4612 },
  { lat: 44.8132, lon: 20.4631 },
  { lat: 44.8141, lon: 20.465 },
  { lat: 44.815, lon: 20.4672 },
  { lat: 44.816, lon: 20.4691 },
];

export const demoRouteProfile: RouteProfile = {
  id: "route-demo-belgrade-evening",
  label: "Thursday evening walk",
  routeLine: normalRoute,
  h3Cells: normalRoute.map(pseudoCell),
  timeBuckets: ["weekday_evening", "weekday_day"],
  anchors: [
    { label: "Home", lat: 44.8125, lon: 20.4612 },
    { label: "Park gate", lat: 44.816, lon: 20.4691 },
  ],
};

export function seedDemoRoute() {
  routeStore.setProfile(demoRouteProfile);
  return demoRouteProfile;
}

export function simulateNormalCommute(): SafetyLocationPoint {
  seedDemoRoute();
  return {
    id: `normal-${Date.now()}`,
    lat: 44.815,
    lon: 20.4672,
    accuracyMeters: 16,
    batteryPct: 73,
    networkState: "online",
    source: "demo_normal",
    createdAt: new Date().toISOString(),
  };
}

export function simulateDeviation(): SafetyLocationPoint {
  seedDemoRoute();
  return {
    id: `deviation-${Date.now()}`,
    lat: 44.8218,
    lon: 20.4798,
    accuracyMeters: 18,
    batteryPct: 71,
    networkState: "online",
    source: "demo_deviation",
    createdAt: new Date().toISOString(),
  };
}
