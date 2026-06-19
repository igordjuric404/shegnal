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
    hour < 6 ? "night" : hour < 10 ? "morning" : hour < 16 ? "day" : hour < 21 ? "evening" : "night";
  return `${weekday}_${part}`;
}

export function pseudoCell(point: { lat: number; lon: number }) {
  return `${point.lat.toFixed(2)}:${point.lon.toFixed(2)}`;
}

export function minDistanceToKnownRoutes(
  point: SafetyLocationPoint,
  routeLine: RouteProfile["routeLine"],
) {
  return Math.min(
    ...routeLine.map((routePoint) =>
      distanceMeters({ lat: point.lat, lon: point.lon }, routePoint),
    ),
  );
}

export function scoreLocationAgainstProfile(
  point: SafetyLocationPoint,
  profile: RouteProfile,
): AnomalyScore {
  const knownCell = profile.h3Cells.includes(pseudoCell(point));
  const distance = minDistanceToKnownRoutes(point, profile.routeLine);
  const unusualTime = !profile.timeBuckets.includes(
    getTimeBucket(new Date(point.createdAt)),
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
        ? `Ana is ${Math.round(distance)}m away from her usual route.`
        : "Point matches the usual route corridor.",
  };
}
