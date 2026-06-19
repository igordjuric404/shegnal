# Feature 2: ML/Anomaly Detection For Usual Routes

## Existing Solution Fit

Use Mapbox Map Matching or Valhalla if you want road-snapped routes. Mapbox Map Matching snaps noisy phone GPS traces to roads, while Valhalla is open source and includes map matching over OpenStreetMap data.

For hackathon speed, do not overbuild this. Use H3 + Turf.

H3 gives a hexagonal geospatial grid; `h3-js` is available for JavaScript/Node. Turf has point-to-line distance and nearest-point-on-line utilities for route-corridor scoring.

## Custom Hackathon Algorithm

Train profile:

```text
Input: historical route points
Output:
  - frequent H3 cells
  - common route polylines
  - time buckets
  - home/work anchors
```

Time buckets:

```ts
function getTimeBucket(date: Date): string {
  const day = date.getDay();
  const hour = date.getHours();

  const weekday = day >= 1 && day <= 5 ? "weekday" : "weekend";
  const part =
    hour < 6 ? "night" :
    hour < 10 ? "morning" :
    hour < 16 ? "day" :
    hour < 21 ? "evening" :
    "night";

  return `${weekday}_${part}`;
}
```

Scoring:

```ts
type AnomalyScore = {
  score: number; // 0..1
  distanceFromCorridorMeters: number;
  knownCell: boolean;
  unusualTime: boolean;
  reason: string;
};

function scoreLocationAgainstProfile(point, profile): AnomalyScore {
  const h3Cell = latLngToCell(point.lat, point.lon, 9);

  const knownCell = profile.h3Cells.includes(h3Cell);
  const distance = minDistanceToKnownRoutes(point, profile.routeLines);
  const unusualTime = !profile.timeBuckets.includes(getTimeBucket(new Date()));

  let score = 0;
  if (!knownCell) score += 0.35;
  if (distance > 300) score += 0.35;
  if (distance > 800) score += 0.20;
  if (unusualTime) score += 0.10;

  return {
    score: Math.min(score, 1),
    distanceFromCorridorMeters: distance,
    knownCell,
    unusualTime,
    reason: buildReason(...),
  };
}
```

Trigger warning only if:

```ts
score >= 0.75 for 2 consecutive sparse pings
```

## Demo Shortcut

Add `DemoRouteSeeder.ts`:

- Seed one “normal route” as GeoJSON.
- Button: “Simulate normal commute.”
- Button: “Simulate deviation.”
- Web dashboard shows route corridor in green and deviation point in red.
- Warning message: “Ana is 740m away from usual Thursday evening route.”

## Files

```text
apps/mobile/src/safety/anomaly/RouteTrainer.ts
apps/mobile/src/safety/anomaly/RouteAnomalyDetector.ts
apps/mobile/src/safety/anomaly/DemoRouteSeeder.ts
apps/server/src/modules/safety/services/AnomalyService.ts
apps/server/src/modules/safety/controllers/anomaly.controller.ts
```

## Acceptance Criteria

- Normal route produces no warning.
- Deviated point produces warning.
- Dashboard shows “warning, not distress.”
- Safe contact receives a non-SOS notification.
