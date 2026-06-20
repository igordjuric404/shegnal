import {
  AnomalyDecision,
  AnomalyScore,
  RouteProfile,
  SafetyLocationPoint,
  TimeBucket,
} from "../safety.types";
import { safetyStore } from "./SafetyStore";

const toRadians = (value: number) => (value * Math.PI) / 180;
const earthRadiusMeters = 6_371_000;

function distanceMeters(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
) {
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function gridCell(point: { lat: number; lon: number }, precision = 3) {
  return `${point.lat.toFixed(precision)}:${point.lon.toFixed(precision)}`;
}

function adjacentCells(cell: string) {
  const [latRaw, lonRaw] = cell.split(":");
  const lat = Number(latRaw);
  const lon = Number(lonRaw);
  const step = 0.001;
  const cells = new Set<string>();
  for (const latOffset of [-step, 0, step]) {
    for (const lonOffset of [-step, 0, step]) {
      cells.add(
        `${(lat + latOffset).toFixed(3)}:${(lon + lonOffset).toFixed(3)}`,
      );
    }
  }
  return cells;
}

function pointToSegmentDistanceMeters(
  point: { lat: number; lon: number },
  start: { lat: number; lon: number },
  end: { lat: number; lon: number },
) {
  const latScale = 111_320;
  const lonScale = Math.cos(toRadians(point.lat)) * 111_320;
  const px = point.lon * lonScale;
  const py = point.lat * latScale;
  const sx = start.lon * lonScale;
  const sy = start.lat * latScale;
  const ex = end.lon * lonScale;
  const ey = end.lat * latScale;
  const dx = ex - sx;
  const dy = ey - sy;

  if (dx === 0 && dy === 0) return distanceMeters(point, start);

  const t = Math.max(
    0,
    Math.min(1, ((px - sx) * dx + (py - sy) * dy) / (dx * dx + dy * dy)),
  );
  const projected = { x: sx + t * dx, y: sy + t * dy };
  return Math.sqrt((px - projected.x) ** 2 + (py - projected.y) ** 2);
}

function minimumRouteDistanceMeters(
  point: SafetyLocationPoint,
  profile: RouteProfile,
) {
  let nearestRouteId: string | undefined;
  let minimumDistance = Number.POSITIVE_INFINITY;

  for (const routeLine of profile.routeLines) {
    const coordinates = routeLine.coordinates.map(([lon, lat]) => ({
      lat,
      lon,
    }));
    for (let index = 0; index < coordinates.length - 1; index += 1) {
      const distance = pointToSegmentDistanceMeters(
        point,
        coordinates[index],
        coordinates[index + 1],
      );
      if (distance < minimumDistance) {
        minimumDistance = distance;
        nearestRouteId = routeLine.id;
      }
    }
  }

  if (!Number.isFinite(minimumDistance)) {
    minimumDistance = Math.min(
      ...profile.anchors.map((anchor) => distanceMeters(point, anchor)),
      Number.POSITIVE_INFINITY,
    );
  }

  return {
    distanceFromCorridorMeters: Number.isFinite(minimumDistance)
      ? Math.round(minimumDistance)
      : 0,
    nearestRouteId,
  };
}

export function getTimeBucket(date: Date): TimeBucket {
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
  return `${weekday}_${part}` as TimeBucket;
}

const demoCoordinates: [number, number][] = [
  [20.4612, 44.8125],
  [20.4631, 44.8132],
  [20.465, 44.8141],
  [20.4672, 44.815],
  [20.4691, 44.816],
];

export const demoRouteProfile: RouteProfile = {
  id: "route-demo-belgrade-evening",
  userId: process.env.SAFETY_DEMO_USER_ID || "demo-user-ana",
  name: "Thursday evening walk",
  kind: "demo",
  h3Resolution: 9,
  h3Cells: demoCoordinates.map(([lon, lat]) => gridCell({ lat, lon })),
  frequentCells: demoCoordinates.map(([lon, lat]) => gridCell({ lat, lon })),
  routeLines: [
    {
      id: "route-line-demo",
      name: "Home to park gate",
      coordinates: demoCoordinates,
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

interface UserAnomalyState {
  consecutiveHighScoreCount: number;
  lastWarningAtMs: number | null;
  lastEvaluatedPointId?: string;
}

export class AnomalyService {
  private readonly states = new Map<string, UserAnomalyState>();
  private readonly threshold = Number(
    process.env.SAFETY_ANOMALY_SCORE_THRESHOLD || 0.75,
  );
  private readonly requiredConsecutive = Number(
    process.env.SAFETY_ANOMALY_CONSECUTIVE_SAMPLES || 2,
  );
  private readonly warningCooldownMs = 15 * 60_000;

  async seedDemoRoute() {
    await safetyStore.load();
    safetyStore.routeProfile = demoRouteProfile;
    await safetyStore.persist();
    return demoRouteProfile;
  }

  async trainFromSamples(input: {
    userId: string;
    profileName: string;
    samples: SafetyLocationPoint[];
    kind?: RouteProfile["kind"];
  }): Promise<RouteProfile> {
    const validSamples = input.samples
      .filter((point) => isValidCoordinate(point.lat, point.lon))
      .filter((point) => !point.accuracyMeters || point.accuracyMeters <= 150)
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );

    const minSamplesRequired = input.kind === "demo" ? 5 : 20;
    if (validSamples.length < Math.min(5, minSamplesRequired)) {
      throw new Error("Not enough valid samples to train route profile");
    }

    const cellCounts = new Map<string, number>();
    for (const sample of validSamples) {
      const cell = gridCell(sample);
      cellCounts.set(cell, (cellCounts.get(cell) ?? 0) + 1);
    }
    const h3Cells = [...cellCounts.keys()];
    const frequentCells = [...cellCounts.entries()]
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .map(([cell]) => cell)
      .slice(0, 30);
    const buckets = [
      ...new Set(
        validSamples.map((sample) => getTimeBucket(new Date(sample.createdAt))),
      ),
    ];

    const now = new Date().toISOString();
    const profile: RouteProfile = {
      id: `route-${input.userId}-${Date.now()}`,
      userId: input.userId,
      name: input.profileName,
      kind: input.kind ?? "custom",
      h3Resolution: 9,
      h3Cells,
      frequentCells:
        frequentCells.length > 0 ? frequentCells : h3Cells.slice(0, 30),
      routeLines: [
        {
          id: `route-line-${Date.now()}`,
          name: input.profileName,
          coordinates: validSamples.map((sample) => [sample.lon, sample.lat]),
          timeBuckets: buckets,
          sampleCount: validSamples.length,
        },
      ],
      anchors: [
        {
          id: "anchor-start",
          label: "home",
          lat: validSamples[0].lat,
          lon: validSamples[0].lon,
          confidence: 0.7,
        },
        {
          id: "anchor-end",
          label: "other",
          lat: validSamples[validSamples.length - 1].lat,
          lon: validSamples[validSamples.length - 1].lon,
          confidence: 0.7,
        },
      ],
      sampleCount: validSamples.length,
      minSamplesRequired,
      lastTrainedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    await safetyStore.load();
    safetyStore.routeProfile = profile;
    await safetyStore.persist();
    return profile;
  }

  score(
    point: SafetyLocationPoint,
    profile: RouteProfile | null = safetyStore.routeProfile,
  ): AnomalyScore {
    if (!profile) {
      return {
        score: 0,
        distanceFromCorridorMeters: 0,
        knownCell: false,
        unusualTime: false,
        poorAccuracy: false,
        consecutiveHighScoreCount: 0,
        threshold: this.threshold,
        reason: "No route profile trained.",
        explanationParts: [
          "No route profile has been trained from location history.",
        ],
      };
    }

    if (profile.sampleCount < profile.minSamplesRequired) {
      return {
        score: 0,
        distanceFromCorridorMeters: 0,
        knownCell: false,
        unusualTime: false,
        poorAccuracy: false,
        consecutiveHighScoreCount: 0,
        threshold: this.threshold,
        reason: "Not enough route history.",
        explanationParts: [
          "Route profile has not met its minimum sample count.",
        ],
      };
    }

    const pointCell = gridCell(point);
    const knownCells = new Set(profile.h3Cells);
    const knownCell =
      knownCells.has(pointCell) ||
      [...adjacentCells(pointCell)].some((cell) => knownCells.has(cell));
    const { distanceFromCorridorMeters, nearestRouteId } =
      minimumRouteDistanceMeters(point, profile);
    const bucket = getTimeBucket(new Date(point.createdAt));
    const knownBuckets = new Set(
      profile.routeLines.flatMap((routeLine) => routeLine.timeBuckets),
    );
    const unusualTime = !knownBuckets.has(bucket);
    const poorAccuracy = Boolean(
      point.accuracyMeters && point.accuracyMeters > 200,
    );
    const explanationParts: string[] = [];
    let score = 0;

    if (!knownCell) {
      score += 0.35;
      explanationParts.push("Point is outside usual route cells.");
    }
    if (distanceFromCorridorMeters > 300) {
      score += 0.35;
      explanationParts.push(
        `Point is ${distanceFromCorridorMeters}m from the nearest usual route.`,
      );
    }
    if (distanceFromCorridorMeters > 800) {
      score += 0.2;
      explanationParts.push("Point is far outside the route corridor.");
    }
    if (unusualTime) {
      score += 0.1;
      explanationParts.push("Current time bucket is unusual for this route.");
    }

    const nearAnchor = profile.anchors.some(
      (anchor) => distanceMeters(point, anchor) < 150,
    );
    if (nearAnchor) score -= 0.1;

    const ignoredBecauseAccuracy =
      poorAccuracy && distanceFromCorridorMeters <= 1_000;
    if (ignoredBecauseAccuracy) {
      score = 0;
      explanationParts.push("GPS accuracy is too poor for a reliable warning.");
    }

    const clipped = Math.max(0, Math.min(score, 1));
    return {
      score: clipped,
      distanceFromCorridorMeters,
      nearestRouteId,
      knownCell,
      unusualTime,
      poorAccuracy,
      ignoredBecauseAccuracy,
      consecutiveHighScoreCount: 0,
      threshold: this.threshold,
      reason:
        clipped >= this.threshold
          ? `Ana is ${distanceFromCorridorMeters}m away from the usual route.`
          : "Normal route corridor.",
      explanationParts:
        explanationParts.length > 0
          ? explanationParts
          : ["Point is inside the usual route corridor."],
    };
  }

  evaluate(point: SafetyLocationPoint): AnomalyDecision {
    const result = this.score(point);
    const state = this.states.get(point.userId) ?? {
      consecutiveHighScoreCount: 0,
      lastWarningAtMs: null,
    };

    if (state.lastEvaluatedPointId === point.id) {
      return {
        action: "none",
        score: {
          ...result,
          consecutiveHighScoreCount: state.consecutiveHighScoreCount,
        },
      };
    }

    state.lastEvaluatedPointId = point.id;
    state.consecutiveHighScoreCount =
      result.score >= this.threshold ? state.consecutiveHighScoreCount + 1 : 0;

    const now = Date.now();
    const warningAllowed =
      !state.lastWarningAtMs ||
      now - state.lastWarningAtMs >= this.warningCooldownMs;
    const shouldWarn =
      state.consecutiveHighScoreCount >= this.requiredConsecutive &&
      warningAllowed;

    if (shouldWarn) state.lastWarningAtMs = now;
    this.states.set(point.userId, state);

    const score = {
      ...result,
      consecutiveHighScoreCount: state.consecutiveHighScoreCount,
    };

    return shouldWarn
      ? {
          action: "warning",
          score,
          warningReason: score.reason,
        }
      : { action: "none", score };
  }
}

export function isValidCoordinate(lat: number, lon: number) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}
