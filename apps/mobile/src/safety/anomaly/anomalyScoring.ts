import { AnomalyScore, RouteProfile, SafetyLocationPoint } from "../types";

const toRadians = (value: number) => (value * Math.PI) / 180;

export function distanceMeters(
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

export function getTimeBucket(date: Date): string {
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

export function pseudoCell(point: { lat: number; lon: number }) {
  return `${point.lat.toFixed(3)}:${point.lon.toFixed(3)}`;
}

export function minDistanceToKnownRoutes(
  point: SafetyLocationPoint,
  routeLines: RouteProfile["routeLines"],
) {
  const routePoints = routeLines.flatMap((line) =>
    line.coordinates.map(([lon, lat]) => ({ lat, lon })),
  );
  return Math.min(
    ...routePoints.map((routePoint) => distanceMeters(point, routePoint)),
  );
}

export function scoreLocationAgainstProfile(
  point: SafetyLocationPoint,
  profile: RouteProfile,
): AnomalyScore {
  const knownCell = profile.h3Cells.includes(pseudoCell(point));
  const distance = minDistanceToKnownRoutes(point, profile.routeLines);
  const knownBuckets = profile.routeLines.flatMap((line) => line.timeBuckets);
  const unusualTime = !knownBuckets.includes(
    getTimeBucket(new Date(point.createdAt)),
  );
  const poorAccuracy = Boolean(
    point.accuracyMeters && point.accuracyMeters > 200,
  );

  let score = 0;
  if (!knownCell) score += 0.35;
  if (distance > 300) score += 0.35;
  if (distance > 800) score += 0.2;
  if (unusualTime) score += 0.1;
  if (poorAccuracy && distance <= 1000) score = 0;

  const clipped = Math.min(score, 1);
  return {
    score: clipped,
    distanceFromCorridorMeters: Math.round(distance),
    knownCell,
    unusualTime,
    poorAccuracy,
    ignoredBecauseAccuracy: poorAccuracy && distance <= 1000,
    consecutiveHighScoreCount: 0,
    threshold: 0.75,
    reason:
      clipped >= 0.75
        ? `Ana is ${Math.round(distance)}m away from her usual route.`
        : "Point matches the usual route corridor.",
    explanationParts:
      clipped >= 0.75
        ? [`Point is ${Math.round(distance)}m from the route corridor.`]
        : ["Point matches the usual route corridor."],
  };
}
