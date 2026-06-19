import { routeStore } from "../db/routeStore";
import { RouteProfile, SafetyLocationPoint } from "../types";
import { getTimeBucket, pseudoCell } from "./anomalyScoring";

export class RouteTrainer {
  train(label: string, points: SafetyLocationPoint[]): RouteProfile {
    const profile: RouteProfile = {
      id: `route-${Date.now()}`,
      userId: points[0]?.userId ?? "demo-user-ana",
      name: label,
      kind: "custom",
      h3Resolution: 9,
      h3Cells: Array.from(new Set(points.map(pseudoCell))),
      frequentCells: Array.from(new Set(points.map(pseudoCell))),
      routeLines: [
        {
          id: `route-line-${Date.now()}`,
          name: label,
          coordinates: points.map((point) => [point.lon, point.lat]),
          timeBuckets: Array.from(
            new Set(
              points.map((point) => getTimeBucket(new Date(point.createdAt))),
            ),
          ),
          sampleCount: points.length,
        },
      ],
      anchors:
        points.length > 0
          ? [
              {
                id: "anchor-start",
                label: "home",
                lat: points[0].lat,
                lon: points[0].lon,
                confidence: 0.7,
              },
              {
                id: "anchor-end",
                label: "other",
                lat: points[points.length - 1].lat,
                lon: points[points.length - 1].lon,
                confidence: 0.7,
              },
            ]
          : [],
      sampleCount: points.length,
      minSamplesRequired: 20,
      lastTrainedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    routeStore.setProfile(profile);
    return profile;
  }
}
