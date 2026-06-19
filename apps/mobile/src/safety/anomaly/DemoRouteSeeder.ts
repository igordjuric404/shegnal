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
  userId: "demo-user-ana",
  name: "Thursday evening walk",
  kind: "demo",
  h3Resolution: 9,
  h3Cells: normalRoute.map(pseudoCell),
  frequentCells: normalRoute.map(pseudoCell),
  routeLines: [
    {
      id: "route-line-demo",
      name: "Thursday evening walk",
      coordinates: normalRoute.map((point) => [point.lon, point.lat]),
      timeBuckets: ["weekday_evening", "weekday_day"],
      sampleCount: 25,
    },
  ],
  anchors: [
    {
      id: "anchor-home",
      label: "home",
      lat: 44.8125,
      lon: 20.4612,
      confidence: 0.9,
    },
    {
      id: "anchor-park",
      label: "other",
      lat: 44.816,
      lon: 20.4691,
      confidence: 0.82,
    },
  ],
  sampleCount: 25,
  minSamplesRequired: 5,
  lastTrainedAt: new Date("2026-06-19T18:00:00.000Z").toISOString(),
  createdAt: new Date("2026-06-19T18:00:00.000Z").toISOString(),
  updatedAt: new Date("2026-06-19T18:00:00.000Z").toISOString(),
};

export function seedDemoRoute() {
  routeStore.setProfile(demoRouteProfile);
  return demoRouteProfile;
}

export function simulateNormalCommute(): SafetyLocationPoint {
  seedDemoRoute();
  return {
    id: `normal-${Date.now()}`,
    userId: "demo-user-ana",
    lat: 44.815,
    lon: 20.4672,
    accuracyMeters: 16,
    batteryPct: 73,
    networkState: "online",
    source: "demo_normal",
    mode: "demo_fast",
    createdAt: new Date().toISOString(),
  };
}

export function simulateDeviation(): SafetyLocationPoint {
  seedDemoRoute();
  return {
    id: `deviation-${Date.now()}`,
    userId: "demo-user-ana",
    lat: 44.8218,
    lon: 20.4798,
    accuracyMeters: 18,
    batteryPct: 71,
    networkState: "online",
    source: "demo_deviation",
    mode: "demo_fast",
    createdAt: new Date().toISOString(),
  };
}
