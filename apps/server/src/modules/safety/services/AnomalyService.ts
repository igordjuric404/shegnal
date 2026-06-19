import {
  AnomalyScore,
  RouteProfile,
  SafetyLocationPoint,
} from "../safety.types";
import { safetyStore } from "./SafetyStore";

const toRadians = (value: number) => (value * Math.PI) / 180;

function distanceMeters(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
) {
  const earthRadius = 6_371_000;
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function pseudoCell(point: { lat: number; lon: number }) {
  return `${point.lat.toFixed(2)}:${point.lon.toFixed(2)}`;
}

function timeBucket(date: Date) {
  const day = date.getDay();
  const hour = date.getHours();
  const weekday = day >= 1 && day <= 5 ? "weekday" : "weekend";
  const part =
    hour < 6
      ? "night"
      : hour < 10
        ? "morning"
        : hour < 16
          ? "day"
          : hour < 21
            ? "evening"
            : "night";
  return `${weekday}_${part}`;
}

export const demoRouteProfile: RouteProfile = {
  id: "route-demo-belgrade-evening",
  label: "Thursday evening walk",
  routeLine: [
    { lat: 44.8125, lon: 20.4612 },
    { lat: 44.8132, lon: 20.4631 },
    { lat: 44.8141, lon: 20.465 },
    { lat: 44.815, lon: 20.4672 },
    { lat: 44.816, lon: 20.4691 },
  ],
  h3Cells: ["44.81:20.46", "44.81:20.47", "44.82:20.47"],
  timeBuckets: ["weekday_evening", "weekday_day"],
  anchors: [
    { label: "Home", lat: 44.8125, lon: 20.4612 },
    { label: "Park gate", lat: 44.816, lon: 20.4691 },
  ],
};

export class AnomalyService {
  private consecutiveHighScores = 0;

  seedDemoRoute() {
    safetyStore.routeProfile = demoRouteProfile;
    return demoRouteProfile;
  }

  score(
    point: SafetyLocationPoint,
    profile = safetyStore.routeProfile ?? demoRouteProfile,
  ): AnomalyScore {
    const knownCell = profile.h3Cells.includes(pseudoCell(point));
    const distance = Math.min(
      ...profile.routeLine.map((routePoint) =>
        distanceMeters({ lat: point.lat, lon: point.lon }, routePoint),
      ),
    );
    const unusualTime = !profile.timeBuckets.includes(
      timeBucket(new Date(point.createdAt)),
    );
    let score = 0;
    if (!knownCell) score += 0.35;
    if (distance > 300) score += 0.35;
    if (distance > 800) score += 0.2;
    if (unusualTime) score += 0.1;
    const clipped = Math.min(score, 1);

    return {
      score: clipped,
      distanceFromCorridorMeters: Math.round(distance),
      knownCell,
      unusualTime,
      reason:
        clipped >= 0.75
          ? `Ana is ${Math.round(distance)}m away from usual Thursday evening route.`
          : "Normal route corridor.",
    };
  }

  evaluate(point: SafetyLocationPoint) {
    const result = this.score(point);
    this.consecutiveHighScores =
      result.score >= 0.75 ? this.consecutiveHighScores + 1 : 0;
    return { ...result, shouldWarn: this.consecutiveHighScores >= 2 };
  }
}
