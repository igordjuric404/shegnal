# Feature 2: ML/Anomaly Detection For Usual Routes

# Executive Summary

This file expands the route-anomaly-detection plan into an implementation-ready blueprint.

The original intent is preserved: after the app observes a user's usual routes for some time, it should detect when a user strays away from those usual paths and send a warning to safe contacts. This must be a warning, not a distress/SOS signal. The hackathon implementation should be impressive but feasible, so the plan uses an explainable geospatial anomaly detector based on sparse location points, H3 cells, time buckets, and Turf route-corridor distance rather than a complex black-box ML model.

The existing plan correctly proposes H3 + Turf for speed, with optional Mapbox Map Matching or Valhalla later. This expanded specification turns that into concrete data models, training workflow, scoring workflow, demo seeding, warning suppression, dashboard visualization, tests, and acceptance criteria.

Primary implementation goal:

```text
Sparse location history
  -> train usual route profile
  -> score each new point against common H3 cells, route corridors, and time buckets
  -> trigger warning when deviation score stays high
  -> show explanation on dashboard
```

Important hackathon assumption: because five-minute sparse points are too coarse for precise turn-by-turn trajectory analysis, the detector should be presented as a "route corridor anomaly warning" rather than exact navigation anomaly detection.

# Global Dependencies

## Project dependencies

- Feature 1 sparse location sharing must exist or be stubbed:
  - `LocationPoint` type.
  - Recent location storage.
  - `POST /safety/location`.
  - Mobile local route samples.
- Feature 11 alert delivery channels should support warning alerts.
- Web dashboard should support rendering route corridor and anomaly markers.
- Server should have MongoDB or equivalent persistence.
- TypeScript available on mobile and server.

## Libraries

Install in both mobile and server if scoring is shared:

```bash
yarn add h3-js @turf/helpers @turf/nearest-point-on-line @turf/point-to-line-distance @turf/turf
```

If package size matters on mobile, implement full scoring on the server and keep only lightweight local scoring on mobile.

## Optional APIs and tools

- Mapbox Map Matching for road-snapped routes:
  - https://docs.mapbox.com/api/navigation/map-matching/
- Valhalla for open-source map matching:
  - https://valhalla.github.io/valhalla/
- H3 geospatial indexing:
  - https://h3geo.org/docs/api/indexing/
- Turf nearest point:
  - https://turfjs.org/docs/api/nearestPointOnLine
- Turf point-to-line distance:
  - https://turfjs.org/docs/api/pointToLineDistance
- MongoDB geospatial indexes:
  - https://www.mongodb.com/docs/manual/core/indexes/index-types/geospatial/2dsphere/

## Environment variables

Optional:

```env
MAPBOX_ACCESS_TOKEN=
SAFETY_ANOMALY_ENABLED=true
SAFETY_ANOMALY_DEMO_MODE=true
SAFETY_ANOMALY_MIN_SAMPLES=20
SAFETY_ANOMALY_SCORE_THRESHOLD=0.75
SAFETY_ANOMALY_CONSECUTIVE_SAMPLES=2
```

## Assumptions

1. User identity is available as `userId`.
2. Sparse points include at least `lat`, `lon`, `createdAt`, and optional `accuracyMeters`.
3. A safe-contact warning channel exists.
4. During the hackathon, demo route data can be seeded instead of waiting days for real route learning.
5. Anomaly detection should be explainable and tunable, not opaque.

### Expanded Implementation Plan

## 1. Define anomaly-specific types

Create or update:

```text
apps/mobile/src/safety/anomaly/anomaly.types.ts
apps/server/src/modules/safety/anomaly.types.ts
```

Add:

```ts
export type TimeBucket =
  | "weekday_night"
  | "weekday_morning"
  | "weekday_day"
  | "weekday_evening"
  | "weekend_night"
  | "weekend_morning"
  | "weekend_day"
  | "weekend_evening";

export type RouteProfileKind =
  | "home_work"
  | "work_home"
  | "custom"
  | "demo"
  | "unknown";

export type RouteLine = {
  id: string;
  name: string;
  coordinates: [number, number][]; // [lon, lat]
  h3Cells: string[];
  timeBuckets: TimeBucket[];
  sampleCount: number;
};

export type RouteProfile = {
  id: string;
  userId: string;
  name: string;
  kind: RouteProfileKind;
  h3Resolution: number;
  h3Cells: string[];
  frequentCells: string[];
  routeLines: RouteLine[];
  anchors: RouteAnchor[];
  sampleCount: number;
  minSamplesRequired: number;
  lastTrainedAt: string;
  createdAt: string;
  updatedAt: string;
};

export type RouteAnchor = {
  id: string;
  label: "home" | "work" | "school" | "gym" | "other";
  lat: number;
  lon: number;
  h3Cell: string;
  confidence: number;
};

export type AnomalyScore = {
  score: number; // 0..1
  distanceFromCorridorMeters: number;
  nearestRouteId?: string;
  knownCell: boolean;
  unusualTime: boolean;
  poorAccuracy: boolean;
  ignoredBecauseAccuracy?: boolean;
  consecutiveHighScoreCount: number;
  threshold: number;
  reason: string;
  explanationParts: string[];
};

export type AnomalyEvaluationInput = {
  userId: string;
  point: {
    id: string;
    lat: number;
    lon: number;
    accuracyMeters?: number;
    createdAt: string;
  };
  profile?: RouteProfile;
};

export type AnomalyDecision =
  | { action: "none"; score: AnomalyScore }
  | { action: "warning"; score: AnomalyScore; warningReason: string };
```

Implementation details:

1. Keep route line coordinates in GeoJSON order `[lon, lat]`.
2. Keep mobile point coordinates in friendly `{ lat, lon }` shape.
3. Store `h3Resolution` in the profile so future migration is possible.
4. Include `explanationParts` so the dashboard can display why the warning fired.
5. Include `ignoredBecauseAccuracy` so poor GPS can avoid false warnings.

## 2. Implement time bucket utility

Create:

```text
apps/mobile/src/safety/anomaly/timeBuckets.ts
apps/server/src/modules/safety/services/timeBuckets.ts
```

Implementation:

```ts
export function getTimeBucket(date: Date): TimeBucket {
  const day = date.getDay();
  const hour = date.getHours();

  const weekday = day >= 1 && day <= 5 ? "weekday" : "weekend";
  const part =
    hour < 6 ? "night" :
    hour < 10 ? "morning" :
    hour < 16 ? "day" :
    hour < 21 ? "evening" :
    "night";

  return `${weekday}_${part}` as TimeBucket;
}
```

Test exact boundaries:

- Monday 05:59 -> `weekday_night`.
- Monday 06:00 -> `weekday_morning`.
- Monday 10:00 -> `weekday_day`.
- Monday 16:00 -> `weekday_evening`.
- Monday 21:00 -> `weekday_night`.
- Saturday 08:00 -> `weekend_morning`.

## 3. Create server data model

Create:

```text
apps/server/src/modules/safety/models/RouteProfile.model.ts
```

Mongoose schema:

```ts
const RouteProfileSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    kind: {
      type: String,
      enum: ["home_work", "work_home", "custom", "demo", "unknown"],
      default: "unknown",
    },
    h3Resolution: { type: Number, default: 9 },
    h3Cells: [{ type: String }],
    frequentCells: [{ type: String }],
    routeLines: [
      {
        id: String,
        name: String,
        coordinates: [[Number]], // [lon, lat]
        h3Cells: [String],
        timeBuckets: [String],
        sampleCount: Number,
      },
    ],
    anchors: [
      {
        id: String,
        label: String,
        lat: Number,
        lon: Number,
        h3Cell: String,
        confidence: Number,
      },
    ],
    sampleCount: { type: Number, default: 0 },
    minSamplesRequired: { type: Number, default: 20 },
    lastTrainedAt: Date,
  },
  { timestamps: true }
);

RouteProfileSchema.index({ userId: 1, kind: 1 });
```

Also create optional anomaly-state model:

```text
apps/server/src/modules/safety/models/AnomalyState.model.ts
```

Fields:

```ts
{
  userId: string;
  lastScore: number;
  consecutiveHighScoreCount: number;
  lastWarningAt?: Date;
  lastEvaluatedPointId?: string;
  updatedAt: Date;
}
```

Purpose:

1. Avoid triggering warning on a single noisy point.
2. Implement cooldown after warning.
3. Prevent duplicate warning for the same location point.

## 4. Implement route sample ingestion

Create or update:

```text
apps/mobile/src/safety/anomaly/RouteTrainer.ts
apps/mobile/src/safety/db/routeStore.ts
```

Mobile local route samples table:

```sql
CREATE TABLE IF NOT EXISTS route_samples (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  h3_cell TEXT NOT NULL,
  accuracy_m REAL,
  speed_mps REAL,
  heading_deg REAL,
  time_bucket TEXT NOT NULL,
  source TEXT NOT NULL,
  created_at TEXT NOT NULL,
  uploaded_for_training INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_route_samples_user_created
ON route_samples(user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_route_samples_user_h3
ON route_samples(user_id, h3_cell);
```

`RouteTrainer` responsibilities:

```ts
export class RouteTrainer {
  async recordPointForTraining(point: LocationPoint): Promise<void>;
  async getRecentTrainingSamples(limit: number): Promise<RouteTrainingSample[]>;
  async markSamplesUploaded(ids: string[]): Promise<void>;
  async buildLocalProfile(samples: RouteTrainingSample[]): Promise<RouteProfileDraft>;
}
```

Execution steps for `recordPointForTraining()`:

1. Ignore point if `accuracyMeters` exists and is greater than `150`.
2. Ignore point if source is `mesh` because relayed points may be stale or incomplete.
3. Convert `lat/lon` to H3 cell at resolution 9:
   - Use `latLngToCell(point.lat, point.lon, 9)`.
4. Compute time bucket from `createdAt`.
5. Insert into `route_samples`.
6. Do not block location upload if route-sample insert fails.

## 5. Implement server training endpoint

Create:

```text
apps/server/src/modules/safety/controllers/anomaly.controller.ts
apps/server/src/modules/safety/services/AnomalyService.ts
```

Endpoint:

```text
POST /safety/anomaly/train
```

Request:

```json
{
  "samples": [
    {
      "id": "point-1",
      "lat": 44.8125,
      "lon": 20.4612,
      "accuracyMeters": 18,
      "speedMps": 1.4,
      "createdAt": "2026-06-19T18:00:00.000Z"
    }
  ],
  "profileName": "Usual evening walk",
  "kind": "custom"
}
```

Training algorithm for hackathon:

1. Validate samples:
   - Minimum 5 samples for demo route.
   - Minimum 20 samples for non-demo training.
   - Drop invalid coordinates.
   - Drop samples with accuracy > 150 meters.
2. Sort samples by `createdAt ASC`.
3. Convert samples to H3 resolution 9.
4. Count H3 cell frequencies.
5. Set `frequentCells` to cells occurring at least twice, or top 30 cells if route is short.
6. Build a route line:
   - Convert sorted samples to `[lon, lat]`.
   - Simplify only if more than 100 points.
   - For hackathon, no complex clustering is required.
7. Extract time buckets from samples.
8. Detect anchors:
   - Group first and last points of trips if trip boundaries exist.
   - For demo, use first point as "start" and last point as "destination".
   - If no trip boundaries exist, anchors can be empty.
9. Save or update `RouteProfile`.
10. Return the created profile.

Response:

```json
{
  "ok": true,
  "profile": {
    "id": "route-profile-id",
    "sampleCount": 26,
    "h3Cells": ["892a100d2cfffff"],
    "routeLines": []
  }
}
```

## 6. Implement scoring utilities

Create:

```text
apps/mobile/src/safety/anomaly/anomalyScoring.ts
apps/server/src/modules/safety/services/anomalyScoring.ts
```

Functions:

```ts
export function scoreLocationAgainstProfile(
  point: AnomalyEvaluationInput["point"],
  profile: RouteProfile,
  options?: Partial<AnomalyScoringOptions>
): AnomalyScore;

export type AnomalyScoringOptions = {
  h3Resolution: number;
  knownCorridorDistanceMeters: number;
  farCorridorDistanceMeters: number;
  poorAccuracyMeters: number;
  threshold: number;
};
```

Default options:

```ts
const DEFAULT_ANOMALY_OPTIONS: AnomalyScoringOptions = {
  h3Resolution: 9,
  knownCorridorDistanceMeters: 300,
  farCorridorDistanceMeters: 800,
  poorAccuracyMeters: 200,
  threshold: 0.75,
};
```

Scoring steps:

1. If no profile or `profile.sampleCount < profile.minSamplesRequired`, return score `0` with reason "Not enough route history".
2. If `accuracyMeters > poorAccuracyMeters`, set `poorAccuracy = true`.
3. For hackathon, do not trigger warning if GPS accuracy is worse than 200 meters unless the point is more than 1000 meters from corridor.
4. Convert point to H3 resolution 9.
5. Determine `knownCell`:
   - true if point H3 cell is in `profile.h3Cells`.
   - also true if any immediate H3 grid neighbor is known.
6. Compute `distanceFromCorridorMeters`:
   - For each route line, use Turf `pointToLineDistance` in kilometers or meters.
   - Convert to meters.
   - Choose minimum distance.
   - If no route line exists, approximate distance based on H3 cell membership.
7. Compute `unusualTime`:
   - false if current bucket appears in any route line or profile time bucket.
8. Score:
   - start at `0`.
   - add `0.35` if not known cell.
   - add `0.35` if distance > 300m.
   - add `0.20` if distance > 800m.
   - add `0.10` if unusual time.
   - subtract `0.10` if point is near a known anchor.
   - cap to `[0, 1]`.
9. Build `explanationParts`, for example:
   - "Point is outside usual H3 route cells."
   - "Point is 740m from nearest usual route."
   - "Current time bucket is unusual for this route."
10. Return score object.

## 7. Implement anomaly evaluation endpoint

Endpoint:

```text
POST /safety/anomaly/evaluate
```

Request:

```json
{
  "pointId": "client-or-server-point-id",
  "lat": 44.8201,
  "lon": 20.4820,
  "accuracyMeters": 22,
  "createdAt": "2026-06-19T18:05:00.000Z"
}
```

Server steps:

1. Resolve user ID.
2. Load current route profile for user.
3. Score point.
4. Load `AnomalyState`.
5. If score >= threshold:
   - increment `consecutiveHighScoreCount`.
6. If score < threshold:
   - reset `consecutiveHighScoreCount` to `0`.
7. If consecutive count reaches required count:
   - check warning cooldown.
   - if no warning sent in last 15 minutes, call alert/warning service.
   - create warning with reason `route_anomaly`.
   - attach score and explanation.
8. Save anomaly state.
9. Return score and decision.

Response:

```json
{
  "ok": true,
  "decision": "warning",
  "score": {
    "score": 0.9,
    "distanceFromCorridorMeters": 740,
    "knownCell": false,
    "unusualTime": false,
    "reason": "Ana is 740m away from the usual Thursday evening route."
  }
}
```

## 8. Integrate evaluation with sparse location flow

Modify Feature 1 location upload success path:

1. After a point is uploaded or captured, call local/server anomaly evaluation if anomaly mode is enabled.
2. Do not block location upload on anomaly evaluation.
3. Only evaluate points from:
   - `periodic`,
   - `fresh_request`,
   - `manual`,
   - `demo`.
4. Do not evaluate points from:
   - `mesh`,
   - stale queued points older than configured threshold,
   - points with very poor accuracy unless in demo.
5. If evaluation returns warning, route it through Feature 11 delivery gateway as warning.
6. Mobile hidden panel should show latest anomaly score for demo visibility.

## 9. Implement demo route seeding

Create:

```text
apps/mobile/src/safety/anomaly/DemoRouteSeeder.ts
apps/server/src/modules/safety/controllers/demo.controller.ts
```

Demo route:

1. Choose a real-looking but non-sensitive route around the demo location.
2. Store as GeoJSON-like line:
   - array of `[lon, lat]`.
3. Build H3 cells from all route points.
4. Save as `RouteProfile` with:
   - `kind: "demo"`,
   - `sampleCount: 25`,
   - `minSamplesRequired: 5`,
   - time bucket including current demo bucket.
5. Add deviation point approximately 700-1000 meters away from route.

Demo controls:

```text
Seed Demo Route
Simulate Normal Commute Point
Simulate Deviation Point
Reset Anomaly State
Force Warning
```

Demo expected behavior:

1. Seed route.
2. Simulate normal point.
3. Score < 0.75.
4. Simulate deviation point.
5. Score >= 0.75.
6. Warning sent to safe contact.
7. Dashboard displays route corridor and deviation explanation.

## 10. Implement dashboard visualization

Create or update:

```text
apps/web/src/features/safety/components/AnomalyPanel.tsx
apps/web/src/features/safety/components/RouteCorridorLayer.tsx
apps/web/src/features/safety/components/AlertTimeline.tsx
```

Dashboard requirements:

1. Draw normal route polyline.
2. Draw known H3 cells or a simplified route corridor if feasible.
3. Draw latest point.
4. If anomaly warning exists:
   - show warning badge, not SOS badge.
   - show score as percentage.
   - show distance from corridor.
   - show explanation text.
   - show timestamp.
5. Provide "Acknowledge warning" button.
6. Provide "Mark route as safe" demo button:
   - For hackathon, this can call a stub that adds current H3 cell to profile.
7. Do not trigger audio streaming for warning.

## 11. Implement warning creation

Modify or create alert service:

```text
apps/server/src/modules/safety/services/AlertService.ts
```

Add method:

```ts
async createRouteAnomalyWarning(input: {
  userId: string;
  pointId?: string;
  score: AnomalyScore;
}): Promise<SafetyAlert>
```

Warning payload must include:

```ts
{
  type: "warning",
  reason: "route_anomaly",
  confidence: score.score,
  metadata: {
    distanceFromCorridorMeters,
    knownCell,
    unusualTime,
    explanationParts
  }
}
```

Delivery:

1. Send warning through lower-urgency channels:
   - socket,
   - push,
   - telegram,
   - optionally SMS.
2. Do not start audio.
3. Do not call mock police.
4. Do not mark SOS active.

### Dependencies and Interactions

## Files created or modified

Mobile:

```text
apps/mobile/src/safety/anomaly/anomaly.types.ts
apps/mobile/src/safety/anomaly/timeBuckets.ts
apps/mobile/src/safety/anomaly/RouteTrainer.ts
apps/mobile/src/safety/anomaly/RouteAnomalyDetector.ts
apps/mobile/src/safety/anomaly/DemoRouteSeeder.ts
apps/mobile/src/safety/anomaly/anomalyScoring.ts
apps/mobile/src/safety/db/routeStore.ts
apps/mobile/src/safety/ui/DemoControlPanel.tsx
```

Server:

```text
apps/server/src/modules/safety/anomaly.types.ts
apps/server/src/modules/safety/models/RouteProfile.model.ts
apps/server/src/modules/safety/models/AnomalyState.model.ts
apps/server/src/modules/safety/services/AnomalyService.ts
apps/server/src/modules/safety/services/anomalyScoring.ts
apps/server/src/modules/safety/services/AlertService.ts
apps/server/src/modules/safety/controllers/anomaly.controller.ts
apps/server/src/modules/safety/safety.routes.ts
```

Web:

```text
apps/web/src/features/safety/components/AnomalyPanel.tsx
apps/web/src/features/safety/components/RouteCorridorLayer.tsx
apps/web/src/features/safety/components/LiveMap.tsx
apps/web/src/features/safety/components/AlertTimeline.tsx
```

## Feature interactions

- Depends on Feature 1 for location points.
- Uses Feature 11 delivery gateway for warning notification.
- Should not trigger Feature 12 audio streaming because warning is not SOS.
- Should not use Feature 10 mesh unless warning happens while offline; if offline, queue warning locally or broadcast mesh warning only if configured.
- Feeds dashboard components shared with Features 3 and 11.

### Edge Cases and Risks

## Data quality risks

1. Sparse five-minute points can miss route details.
2. GPS drift can place the user outside a route corridor.
3. Indoor or urban canyon GPS accuracy can exceed 200m.
4. User may intentionally take a new safe route.
5. User may travel by car/bus/taxi and appear far from walking route.
6. Current time bucket may be unusual but harmless.
7. Demo seeded route may conflict with real location if not reset.

## Model risks

1. Too few samples cause false warnings.
2. H3 resolution 9 may be too fine for sparse data in some areas.
3. A fixed 300m threshold may be too small in rural areas and too large in dense urban routes.
4. Frequent cells alone can misclassify parallel streets.
5. Map matching requires API tokens, network, rate limits, and road/path data.

## System risks

1. Warning delivery may fail if Feature 11 is incomplete.
2. Anomaly endpoint could be called repeatedly for old queued points.
3. Duplicate warnings can annoy safe contacts.
4. Dashboard route rendering can break if line coordinates are `[lat, lon]` instead of `[lon, lat]`.

## Mitigations

1. Require consecutive high scores.
2. Add cooldown after warning.
3. Ignore poor-accuracy points.
4. Use demo route seeding for hackathon reliability.
5. Always display the explanation and score.
6. Let user mark route as safe later.

# Implementation Order

1. Implement `TimeBucket` utility and tests.
2. Add anomaly types.
3. Add server `RouteProfile` and `AnomalyState` models.
4. Implement scoring utility with static route profile.
5. Add `DemoRouteSeeder` and seed profile endpoint.
6. Add `/safety/anomaly/evaluate`.
7. Connect high score to warning alert creation.
8. Add mobile integration after location capture.
9. Add dashboard anomaly panel and route rendering.
10. Add "simulate normal" and "simulate deviation" demo controls.
11. Add cooldown and duplicate warning protection.
12. Add optional map matching only if all core demo behavior works.

# add tests

## Unit tests: time bucket

1. Monday 05:59 -> `weekday_night`.
2. Monday 06:00 -> `weekday_morning`.
3. Monday 10:00 -> `weekday_day`.
4. Monday 16:00 -> `weekday_evening`.
5. Monday 21:00 -> `weekday_night`.
6. Saturday 08:00 -> `weekend_morning`.

## Unit tests: H3 conversion

1. Valid coordinate converts to non-empty H3 cell.
2. Same coordinate with same resolution returns same H3 cell.
3. Invalid coordinate throws or returns validation error.
4. Neighbor-cell logic treats immediate neighbor as near-known when enabled.

## Unit tests: scoring

Use a profile with one straight route line.

1. Point on route:
   - Expected score < 0.3.
   - Expected `knownCell` true if H3 cell included.
2. Point 100m from route:
   - Expected score below threshold.
3. Point 500m from route:
   - Expected score includes corridor penalty.
4. Point 900m from route:
   - Expected score >= 0.75 if unknown cell.
5. Unusual time:
   - Expected score increases by 0.10.
6. Poor accuracy 300m:
   - Expected warning suppressed or `ignoredBecauseAccuracy = true`.
7. No profile:
   - Expected action `none` and reason "Not enough route history".
8. Profile with insufficient samples:
   - Expected no warning.

## Unit tests: training

1. Samples sorted out of order produce ordered route line.
2. Samples with accuracy > 150m are dropped.
3. H3 cells are deduplicated.
4. Frequent cells are computed correctly.
5. Profile stores coordinates as `[lon, lat]`.
6. Demo profile uses `minSamplesRequired = 5`.

## Unit tests: anomaly state

1. First high score increments consecutive count to 1.
2. Second high score triggers warning when required count is 2.
3. Low score resets consecutive count.
4. Duplicate evaluation of same point does not increment twice.
5. Warning cooldown prevents repeated warnings inside cooldown window.

## Integration tests

1. Train profile endpoint:
   - POST 20 samples.
   - Expected route profile created.
2. Evaluate normal point:
   - Expected decision `none`.
3. Evaluate deviation point twice:
   - Expected second evaluation triggers warning.
4. Warning alert creation:
   - Expected alert type `warning`, reason `route_anomaly`.
5. Delivery gateway integration:
   - Expected warning sent only through warning channels.
6. Dashboard socket event:
   - Expected web receives warning and displays anomaly metadata.

## End-to-end/manual tests

1. Seed demo route in hidden panel.
2. Open web dashboard.
3. Simulate normal commute point.
4. Confirm no warning.
5. Simulate deviation point.
6. Confirm dashboard shows warning, route corridor, anomaly score, and explanation.
7. Confirm SOS state is not activated.
8. Confirm audio streaming does not start.
9. Confirm safe contact receives warning notification.

# add acceptance criteria

## Feature-level acceptance criteria

1. `RouteTrainer.ts`, `RouteAnomalyDetector.ts`, and `DemoRouteSeeder.ts` exist in mobile anomaly directory.
2. `AnomalyService.ts` and `anomaly.controller.ts` exist on the server.
3. `RouteProfile` model persists H3 cells, route lines, time buckets, and sample counts.
4. `AnomalyState` or equivalent state prevents duplicate and single-point warnings.
5. H3 resolution is configurable and stored in the route profile.
6. Turf is used to compute distance from point to route line or an equivalent tested distance function exists.
7. Time bucket logic is implemented and tested.
8. The scoring function returns score, distance, known-cell flag, unusual-time flag, and human-readable explanation.
9. Poor GPS accuracy is explicitly handled.
10. The demo route seeder can create a route profile without waiting for real user history.
11. Normal demo point does not trigger warning.
12. Deviated demo point triggers a warning alert.
13. Route anomaly warning has `type = "warning"` and `reason = "route_anomaly"`.
14. Route anomaly warning does not start SOS audio.
15. Dashboard shows warning as warning, not distress.
16. Dashboard renders normal route and deviation point.
17. Warning delivery uses Feature 11 lower-urgency warning channel strategy.
18. Tests cover scoring, training, warning threshold, duplicate prevention, and dashboard output.

## Project-level acceptance criteria for this file

1. The original route-anomaly goal is preserved.
2. The plan avoids overbuilding black-box ML while still presenting an explainable ML-style detector.
3. The implementation steps are atomic and executable.
4. Dependencies, risks, tests, and acceptance criteria are explicit.
5. Future agents should not need substantial research to implement the hackathon anomaly feature.
