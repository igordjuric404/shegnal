import { routeStore } from "../db/routeStore";
import { RouteProfile, SafetyLocationPoint } from "../types";
import { getTimeBucket, pseudoCell } from "./anomalyScoring";

export class RouteTrainer {
  train(label: string, points: SafetyLocationPoint[]): RouteProfile {
    const profile: RouteProfile = {
      id: `route-${Date.now()}`,
      label,
      h3Cells: Array.from(new Set(points.map(pseudoCell))),
      routeLine: points.map((point) => ({ lat: point.lat, lon: point.lon })),
      timeBuckets: Array.from(
        new Set(points.map((point) => getTimeBucket(new Date(point.createdAt)))),
      ),
      anchors:
        points.length > 0
          ? [
              { label: "Start", lat: points[0].lat, lon: points[0].lon },
              {
                label: "End",
                lat: points[points.length - 1].lat,
                lon: points[points.length - 1].lon,
              },
            ]
          : [],
    };
    routeStore.setProfile(profile);
    return profile;
  }
}
