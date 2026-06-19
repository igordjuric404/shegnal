# Feature 1: Sparse Location Sharing, Not Continuous

# Executive Summary

This file expands the existing sparse-location-sharing plan into an implementation-ready blueprint for a future autonomous implementation agent.

The original intent is preserved: reuse the Locatr mobile/web/backend foundation and change location publishing from continuous live tracking to battery-conscious sparse beacons. The core feature is a `LocationBeaconService` that periodically records a single location point, stores it locally first, uploads it when possible, and supports faster update modes during SOS or demo scenarios.

The existing plan already defines the important primitives: Locatr as the base, Expo Location, SQLite outbox persistence, MongoDB GeoJSON `Point` storage, location modes, and a basic server contract. The work required now is to make those ideas executable: define exact data types, storage tables, service methods, permission handling, mode transitions, upload/retry behavior, server validation, geospatial indexes, dashboard updates, failure handling, tests, and acceptance criteria.

Primary implementation goal:

```text
Mobile app periodically captures sparse location points
  -> persists each point locally
  -> attempts upload to backend
  -> emits updates to safe-contact dashboard
  -> keeps functioning when temporarily offline
  -> switches to aggressive location mode during SOS
```

Important assumption: this is a hackathon prototype. Exact background execution every five minutes is not guaranteed on iOS/Android, so the implementation must be demo-controllable and must use foreground/armed mode or a development build for reliable stage behavior.

# Global Dependencies

## Project dependencies

- Existing Locatr fork or equivalent monorepo with:
  - React Native / Expo mobile app.
  - Node.js / Express / TypeScript server.
  - MongoDB persistence.
  - Socket.io or equivalent real-time channel.
  - Web dashboard with map rendering.
- TypeScript shared types or duplicated mobile/server interfaces.
- Authentication/user identity system from Locatr or a hackathon stub user provider.
- Mapbox token if the existing Locatr map uses Mapbox.

## Mobile dependencies

Install or confirm these packages in `apps/mobile`:

```bash
yarn add expo-location expo-task-manager expo-sqlite expo-secure-store
```

Recommended supporting packages:

```bash
yarn add @react-native-community/netinfo react-native-uuid
```

Optional but useful:

```bash
yarn add expo-battery expo-device
```

## Server dependencies

Confirm or install in `apps/server`:

```bash
yarn add mongoose zod nanoid
```

Use existing Express, Socket.io, and MongoDB dependencies if already present.

## External API and documentation references

- Expo Location: https://docs.expo.dev/versions/latest/sdk/location/
- Expo TaskManager: https://docs.expo.dev/versions/latest/sdk/task-manager/
- Expo SQLite: https://docs.expo.dev/versions/latest/sdk/sqlite/
- Expo SecureStore: https://docs.expo.dev/develop/user-interface/store-data/
- MongoDB `2dsphere` indexes: https://www.mongodb.com/docs/manual/core/indexes/index-types/geospatial/2dsphere/
- Android background location limits: https://developer.android.com/about/versions/oreo/background-location-limits

## Required environment variables

Server:

```env
MONGODB_URI=
SOCKET_IO_PATH=/socket.io
SAFETY_DEMO_USER_ID=demo-user-ana
SAFETY_ENABLE_DEMO_MODE=true
```

Mobile:

```env
EXPO_PUBLIC_API_BASE_URL=
EXPO_PUBLIC_SOCKET_URL=
EXPO_PUBLIC_SAFETY_DEMO_MODE=true
```

## Required app configuration

Add or confirm mobile permission strings:

iOS `Info.plist` / Expo config:

```json
{
  "ios": {
    "infoPlist": {
      "NSLocationWhenInUseUsageDescription": "Used to share your sparse walking location with trusted contacts.",
      "NSLocationAlwaysAndWhenInUseUsageDescription": "Used to update your location during active safety sessions and emergencies.",
      "UIBackgroundModes": ["location"]
    }
  }
}
```

Android manifest / Expo config:

```json
{
  "android": {
    "permissions": [
      "ACCESS_COARSE_LOCATION",
      "ACCESS_FINE_LOCATION",
      "ACCESS_BACKGROUND_LOCATION"
    ]
  }
}
```

For the hackathon, background location can be implemented but the demo must not depend on it. The app should work with foreground timers and a visible "walk started" mode.

### Expanded Implementation Plan

## 1. Confirm baseline repository state

1. Open the Locatr fork.
2. Identify the mobile app entry point, likely under `apps/mobile`.
3. Identify the server routing entry point, likely under `apps/server/src`.
4. Identify the web dashboard map component, likely under `apps/web`.
5. Run the existing project once before changing code:
   - Start MongoDB.
   - Start server.
   - Start web dashboard.
   - Start mobile app.
6. Record exact commands in a local `docs/hackathon-runbook.md`.
7. Do not implement this feature until the baseline app can start.

Expected output:

```text
Repository boots locally and the implementation agent knows where mobile, server, and web code live.
```

## 2. Define shared location types

Create or update:

```text
apps/mobile/src/safety/types.ts
apps/server/src/modules/safety/safety.types.ts
```

Add these types:

```ts
export type LocationMode =
  | "demo_fast"
  | "sparse_normal"
  | "battery_saver"
  | "sos_active"
  | "stationary"
  | "mesh_only"
  | "stopped";

export type LocationSource =
  | "periodic"
  | "fresh_request"
  | "sos"
  | "anomaly"
  | "mesh"
  | "watch"
  | "manual"
  | "demo";

export type SafetyNetworkState =
  | "online"
  | "offline"
  | "poor"
  | "mesh_only"
  | "unknown";

export type LocationPoint = {
  id: string;
  userId: string;
  lat: number;
  lon: number;
  accuracyMeters?: number;
  altitudeMeters?: number | null;
  speedMps?: number | null;
  headingDeg?: number | null;
  batteryPct?: number | null;
  networkState?: SafetyNetworkState;
  source: LocationSource;
  mode: LocationMode;
  createdAt: string;
  uploadedAt?: string;
};

export type LocationUploadRequest = {
  id: string;
  lat: number;
  lon: number;
  accuracyMeters?: number;
  altitudeMeters?: number | null;
  speedMps?: number | null;
  headingDeg?: number | null;
  batteryPct?: number | null;
  networkState?: SafetyNetworkState;
  source: LocationSource;
  mode: LocationMode;
  createdAt: string;
};

export type LocationUploadResponse = {
  ok: true;
  locationPointId: string;
  serverReceivedAt: string;
};
```

Implementation details:

1. Keep latitude and longitude as separate fields in API contracts for easy mobile use.
2. Convert to GeoJSON `[lon, lat]` only on the server persistence layer.
3. Always include a client-generated `id` for idempotency.
4. Use ISO 8601 strings for timestamps.
5. Reject invalid coordinates on both mobile and server.

## 3. Create local SQLite persistence

Create:

```text
apps/mobile/src/safety/db/safetyDb.ts
apps/mobile/src/safety/db/migrations.ts
apps/mobile/src/safety/db/eventOutbox.ts
```

Add SQLite tables:

```sql
CREATE TABLE IF NOT EXISTS local_location_points (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  accuracy_m REAL,
  altitude_m REAL,
  speed_mps REAL,
  heading_deg REAL,
  battery_pct REAL,
  network_state TEXT,
  source TEXT NOT NULL,
  mode TEXT NOT NULL,
  uploaded INTEGER NOT NULL DEFAULT 0,
  upload_attempt_count INTEGER NOT NULL DEFAULT 0,
  last_upload_error TEXT,
  created_at TEXT NOT NULL,
  uploaded_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_local_location_uploaded_created
ON local_location_points(uploaded, created_at);

CREATE TABLE IF NOT EXISTS outbox_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

Implement helper methods:

```ts
export async function initSafetyDb(): Promise<void>;
export async function insertLocalLocationPoint(point: LocationPoint): Promise<void>;
export async function markLocationUploaded(id: string, uploadedAt: string): Promise<void>;
export async function markLocationUploadFailed(id: string, error: string): Promise<void>;
export async function getQueuedLocationPoints(limit: number): Promise<LocationPoint[]>;
export async function deleteOldUploadedLocationPoints(olderThanDays: number): Promise<number>;
```

Required behavior:

1. `initSafetyDb()` runs exactly once during app startup.
2. Table creation is idempotent.
3. Insert location point before any network call.
4. Do not delete unuploaded location points.
5. Delete or compact old uploaded points only after upload succeeds.
6. If SQLite is unavailable or migration fails, show an error in the hidden demo/debug panel and continue with in-memory mode only for the current session.

## 4. Implement location permission service

Create:

```text
apps/mobile/src/safety/location/locationPermissions.ts
```

Implement:

```ts
export type LocationPermissionState = {
  foregroundGranted: boolean;
  backgroundGranted: boolean;
  canAskAgainForeground: boolean;
  canAskAgainBackground: boolean;
  statusText: string;
};

export async function ensureForegroundLocationPermission(): Promise<LocationPermissionState>;
export async function requestBackgroundLocationPermissionIfUseful(): Promise<LocationPermissionState>;
export async function getCurrentLocationPermissionState(): Promise<LocationPermissionState>;
```

Atomic requirements:

1. On first app launch, request foreground location only when the user starts a walk or enables safety features.
2. Request background location only after foreground location is granted.
3. If background permission is denied, keep sparse foreground beacons working.
4. If foreground permission is denied:
   - stop location beacons,
   - show "Location unavailable" in the UI,
   - allow manual SOS to proceed without location,
   - include `lastLocation: null` in alert payloads.
5. If permission status cannot be read, return a state with `foregroundGranted: false` and a useful `statusText`.
6. Never crash because a permission promise rejects.

## 5. Implement `LocationBeaconService`

Create:

```text
apps/mobile/src/safety/location/LocationBeaconService.ts
```

Class interface:

```ts
export class LocationBeaconService {
  async start(mode: LocationMode, overrideIntervalMs?: number): Promise<void>;
  async stop(reason?: string): Promise<void>;
  async setMode(mode: LocationMode): Promise<void>;
  getMode(): LocationMode;
  getLastPoint(): LocationPoint | null;
  async getFreshPoint(source: LocationSource): Promise<LocationPoint>;
  async sendPoint(point: LocationPoint): Promise<void>;
  async flushQueuedPoints(): Promise<void>;
}
```

Internal state:

```ts
type LocationBeaconInternalState = {
  mode: LocationMode;
  timerId: ReturnType<typeof setInterval> | null;
  isRunning: boolean;
  isCapturing: boolean;
  lastPoint: LocationPoint | null;
  lastUploadAt: string | null;
  consecutiveFailures: number;
};
```

Mode intervals:

```ts
const LOCATION_MODE_INTERVALS_MS: Record<LocationMode, number | null> = {
  demo_fast: 15_000,
  sparse_normal: 5 * 60_000,
  battery_saver: 15 * 60_000,
  sos_active: 10_000,
  stationary: 30 * 60_000,
  mesh_only: null,
  stopped: null,
};
```

`start()` execution steps:

1. Call `initSafetyDb()`.
2. Read and validate foreground permission.
3. If permission is not granted, throw a controlled `LocationPermissionError`.
4. Stop any existing timer to avoid duplicate beacon loops.
5. Store the requested mode.
6. Capture and send one point immediately unless mode is `mesh_only` or `stopped`.
7. Start a foreground timer with the mode interval.
8. Register a background task only when:
   - background permission is granted,
   - the app is running a development build or native build,
   - the mode is not `demo_fast` or `stopped`.
9. Update UI state through the global safety store.

`stop()` execution steps:

1. Clear foreground timer if present.
2. Stop background location updates if they were started.
3. Set mode to `stopped`.
4. Set `isRunning` to false.
5. Emit an app event such as `location:beacon-stopped`.
6. Do not delete queued points.

`getFreshPoint()` execution steps:

1. Ensure no concurrent `getFreshPoint()` call is already running.
2. Call `Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })`.
3. If balanced accuracy fails or times out, retry once with lower accuracy.
4. Map Expo result to `LocationPoint`.
5. Attach:
   - generated UUID,
   - current user ID,
   - current mode,
   - source,
   - createdAt timestamp,
   - network state,
   - optional battery percentage.
6. Validate coordinate ranges:
   - latitude between `-90` and `90`,
   - longitude between `-180` and `180`.
7. Reject stale locations if the platform returns an old timestamp older than 10 minutes, unless no other location is available.
8. Save locally before upload.
9. Return the point even if upload later fails.

`sendPoint()` execution steps:

1. Insert point into `local_location_points` if not already present.
2. If mode is `mesh_only`, do not call backend.
3. If simulated offline mode is enabled, mark upload failed with reason `SIMULATED_OFFLINE`.
4. POST to `/safety/location`.
5. On HTTP `200` or `201`, mark point uploaded.
6. On HTTP `409`, treat as success if the conflict is duplicate idempotency.
7. On HTTP `400`, mark failed with validation error and do not retry automatically.
8. On HTTP `401`/`403`, mark failed and trigger auth refresh if auth infrastructure exists.
9. On network timeout or `5xx`, keep queued and increment retry count.
10. Emit an app-level event for UI updates.

`flushQueuedPoints()` execution steps:

1. Query up to 50 unuploaded points ordered by `created_at ASC`.
2. Upload one by one or in small batches if batch endpoint exists.
3. Stop after 3 consecutive failures to avoid battery/network drain.
4. Use exponential backoff for repeated failures.
5. Mark successes immediately.
6. Keep failures with `last_upload_error`.

## 6. Register optional background task

Create:

```text
apps/mobile/src/safety/location/backgroundLocationTask.ts
```

Task name:

```ts
export const SAFETY_BACKGROUND_LOCATION_TASK = "SAFETY_BACKGROUND_LOCATION_TASK";
```

Implementation steps:

1. Define the task at module import time using `TaskManager.defineTask`.
2. Extract location data from the task event.
3. Normalize each point to `LocationPoint`.
4. Store points in SQLite.
5. Attempt upload if network is available.
6. Avoid importing UI-specific modules inside the task.
7. Log task errors to a local debug log table or console.
8. If running in Expo Go or unsupported environment, skip registration and record a warning.

Background registration:

```ts
await Location.startLocationUpdatesAsync(SAFETY_BACKGROUND_LOCATION_TASK, {
  accuracy: Location.Accuracy.Balanced,
  timeInterval: 5 * 60_000,
  distanceInterval: 100,
  showsBackgroundLocationIndicator: false,
  foregroundService: {
    notificationTitle: "Walk Companion active",
    notificationBody: "Sparse safety location mode is running.",
  },
});
```

Important: for hackathon demo, do not rely on this task firing exactly every five minutes. Keep `demo_fast` foreground timer as the reliable path.

## 7. Implement server model and indexes

Create or update:

```text
apps/server/src/modules/safety/models/LocationPoint.model.ts
```

Mongoose schema:

```ts
const LocationPointSchema = new Schema(
  {
    clientPointId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], required: true },
    },
    accuracyMeters: Number,
    altitudeMeters: Number,
    speedMps: Number,
    headingDeg: Number,
    batteryPct: Number,
    networkState: String,
    source: String,
    mode: String,
    clientCreatedAt: { type: Date, required: true },
    serverReceivedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

LocationPointSchema.index({ location: "2dsphere" });
LocationPointSchema.index({ userId: 1, clientCreatedAt: -1 });
LocationPointSchema.index({ userId: 1, clientPointId: 1 }, { unique: true });
```

Validation rules:

1. `lat` must be number and between `-90` and `90`.
2. `lon` must be number and between `-180` and `180`.
3. `createdAt` must be parseable as a date.
4. `source` must be one of the known `LocationSource` values.
5. `mode` must be one of the known `LocationMode` values.
6. `accuracyMeters`, if present, must be positive and less than a generous cap, such as `100000`.
7. If `clientPointId` already exists for the same user, return success with the existing server ID.

## 8. Implement server controller and service

Create:

```text
apps/server/src/modules/safety/controllers/location.controller.ts
apps/server/src/modules/safety/services/LocationService.ts
apps/server/src/modules/safety/safety.routes.ts
```

Endpoint:

```text
POST /safety/location
```

Controller steps:

1. Authenticate or resolve demo user ID.
2. Parse request body.
3. Validate with `zod` or equivalent.
4. Call `LocationService.saveLocationPoint(userId, body)`.
5. Emit `location:updated` through Socket.io to:
   - the user room,
   - safe-contact dashboard rooms,
   - any demo dashboard room.
6. Return:

```json
{
  "ok": true,
  "locationPointId": "server-id",
  "serverReceivedAt": "2026-06-19T18:00:00.000Z"
}
```

Service steps:

1. Convert `lat/lon` to GeoJSON:
   - coordinates order must be `[lon, lat]`.
2. Upsert by `{ userId, clientPointId }`.
3. Do not overwrite existing points with different coordinates unless explicitly allowed.
4. Return existing point on idempotent duplicate upload.
5. Provide `getLatestLocationForUser(userId)`.
6. Provide `getRecentLocationPoints(userId, limit)` for anomaly detection and dashboard trace.

Additional endpoint:

```text
GET /safety/location/latest/:userId
```

Behavior:

1. Check that requester has permission or is demo mode.
2. Query most recent point by `clientCreatedAt DESC`.
3. Return `404` if no point exists.
4. Return lat/lon converted back from GeoJSON.

## 9. Implement web dashboard update

Create or update:

```text
apps/web/src/features/safety/components/LastKnownLocationCard.tsx
apps/web/src/features/safety/components/LiveMap.tsx
apps/web/src/features/safety/hooks/useSafetySocket.ts
```

Dashboard requirements:

1. Show latest point on map.
2. Show timestamp in human-readable form.
3. Show accuracy in meters.
4. Show source and mode.
5. Show stale warning if latest point is older than 10 minutes.
6. Subscribe to Socket.io `location:updated`.
7. Fetch latest location on dashboard load.
8. If no location exists, show "No location received yet."

Map requirements:

1. Marker uses latest point.
2. Optional small breadcrumb trail uses recent points.
3. Do not animate map on every update if user is manually panning.
4. Provide a "center on user" button.

## 10. Implement mobile UI status card

Create or update:

```text
apps/mobile/src/safety/ui/WalkCompanionHome.tsx
```

Add status card fields:

```text
Sparse location mode: demo_fast / sparse_normal / battery_saver / sos_active
Last captured: <timestamp>
Last uploaded: <timestamp or queued>
Accuracy: <meters>
Queued points: <count>
Network: online/offline/mesh-only
```

Actions:

1. Start walk.
2. Stop walk.
3. Toggle demo fast mode.
4. Force send location now.
5. Flush outbox.

UI failure states:

1. Permission denied.
2. GPS unavailable.
3. Offline queue active.
4. Backend upload failed.
5. No safe contacts configured.

## 11. Implement demo controls

Create or update:

```text
apps/mobile/src/safety/ui/DemoControlPanel.tsx
```

Demo controls:

1. `Start demo_fast beacons`.
2. `Start sparse_normal beacons`.
3. `Stop beacons`.
4. `Capture one fresh point`.
5. `Simulate offline`.
6. `Simulate poor network`.
7. `Flush queued points`.
8. `Clear local uploaded points`.
9. `Seed fake location around demo route`.

Implementation detail:

- Demo offline mode must not turn off device networking. It should set a local flag that makes `sendPoint()` behave as though the backend is unreachable.

## 12. Add logging and instrumentation

Add a lightweight logger:

```text
apps/mobile/src/safety/logging/safetyLogger.ts
```

Log events:

1. Permission requested.
2. Permission result.
3. Beacon service started/stopped.
4. Point captured.
5. Point upload succeeded.
6. Point upload failed.
7. Outbox flush started/completed.
8. Background task registered/skipped.
9. Background task executed.

Server logs:

1. Location upload received.
2. Location validation failed.
3. Location duplicate received.
4. Socket emission failed.

### Dependencies and Interactions

## Files created or changed by this feature

Mobile:

```text
apps/mobile/src/safety/types.ts
apps/mobile/src/safety/db/safetyDb.ts
apps/mobile/src/safety/db/migrations.ts
apps/mobile/src/safety/db/eventOutbox.ts
apps/mobile/src/safety/location/locationPermissions.ts
apps/mobile/src/safety/location/LocationBeaconService.ts
apps/mobile/src/safety/location/backgroundLocationTask.ts
apps/mobile/src/safety/ui/WalkCompanionHome.tsx
apps/mobile/src/safety/ui/DemoControlPanel.tsx
apps/mobile/src/safety/logging/safetyLogger.ts
```

Server:

```text
apps/server/src/modules/safety/safety.types.ts
apps/server/src/modules/safety/models/LocationPoint.model.ts
apps/server/src/modules/safety/controllers/location.controller.ts
apps/server/src/modules/safety/services/LocationService.ts
apps/server/src/modules/safety/safety.routes.ts
```

Web:

```text
apps/web/src/features/safety/components/LiveMap.tsx
apps/web/src/features/safety/components/LastKnownLocationCard.tsx
apps/web/src/features/safety/hooks/useSafetySocket.ts
```

## Feature interactions

- Feature 2 route anomaly detection consumes recent sparse points.
- Feature 3 location request calls `LocationBeaconService.getFreshPoint("fresh_request")`.
- Feature 10 offline SMS and mesh reuses local location points when the backend is unavailable.
- Feature 11 alert delivery channels include location links generated from latest point.
- Feature 12 one-way audio uses latest point in the SOS dashboard.
- Feature 13 reverse audio flow uses the alert's last known location to contextualize audio.

## Data flow

```text
LocationBeaconService
  -> SQLite local_location_points
  -> POST /safety/location
  -> MongoDB LocationPoint
  -> Socket.io location:updated
  -> Web dashboard map/card
```

## Configuration dependencies

- API base URL must be available to mobile.
- Socket URL must be available to web and mobile.
- Demo user ID must be consistent across mobile, server, and web.
- MongoDB must support `2dsphere` index creation.
- Location permissions must be declared in native config.

### Edge Cases and Risks

## Platform and OS risks

1. iOS may not run exact 5-minute background timers.
2. Android may throttle background location if not using foreground service behavior.
3. Expo Go may not support the required background task behavior.
4. Simulators may return mocked or unavailable GPS data.
5. iOS may display location indicators depending on permission mode and OS version.
6. Android background permission prompts may require a settings screen rather than an inline prompt.

## Data risks

1. Coordinates may arrive as `0,0` due to simulator/default/mock behavior.
2. GeoJSON coordinate order can be accidentally reversed; server must store `[lon, lat]`.
3. User clock may be incorrect; store both client and server timestamps.
4. Duplicate client IDs can occur if UUID generation fails; use robust UUID library.
5. Accuracy may be poor indoors; show accuracy rather than hiding uncertainty.
6. Very sparse points may be insufficient for precise route anomaly detection.

## Network risks

1. Upload may time out after location is saved locally.
2. Backend may accept upload but mobile may not receive response.
3. Mobile may upload duplicate points after retry.
4. Socket event may fail even if database save succeeds.
5. Safe-contact dashboard may be open before any point exists.

## UX risks

1. User may deny permission and then expect SOS to include location.
2. User may think "every five minutes" is exact; UI should show actual last timestamp.
3. Demo mode could accidentally be left enabled; isolate with explicit config flag.
4. Rapid `demo_fast` updates could make the app appear continuous; label as demo acceleration.

## Security and privacy risks

1. Routine location history should not be kept forever.
2. Server must verify requester permissions for latest-location APIs.
3. Logs must not expose precise location in production logs.
4. Local SQLite data is not automatically encrypted; use SecureStore for keys and consider SQLCipher later.

# Implementation Order

1. Confirm Locatr baseline runs.
2. Add shared types.
3. Add SQLite DB and outbox helpers.
4. Add location permissions service.
5. Implement `LocationBeaconService` foreground path.
6. Add server model, validation, and `POST /safety/location`.
7. Wire mobile upload to server.
8. Add web latest-location card and map update.
9. Add queued upload flush.
10. Add demo controls.
11. Add optional background task.
12. Add cleanup/retention.
13. Add logs and tests.
14. Only after sparse location is stable, integrate with Feature 3, Feature 2, and SOS flows.

# add tests

## Unit tests: mobile types and utilities

Create tests for:

1. Coordinate validation:
   - Input: `{ lat: 44.8125, lon: 20.4612 }`.
   - Expected: valid.
   - Input: `{ lat: 120, lon: 20 }`.
   - Expected: invalid latitude.
   - Input: `{ lat: 44, lon: 220 }`.
   - Expected: invalid longitude.

2. Mode interval mapping:
   - Input: `demo_fast`.
   - Expected: `15000`.
   - Input: `mesh_only`.
   - Expected: `null`.
   - Input: `sos_active`.
   - Expected: `10000`.

3. Expo location normalization:
   - Mock Expo location response with coords and timestamp.
   - Expected output includes generated id, userId, lat, lon, accuracy, source, mode, createdAt.

4. Stale location detection:
   - Input: timestamp older than 10 minutes.
   - Expected: flagged as stale or retried.

## Unit tests: SQLite/outbox

1. Migration idempotency:
   - Run `initSafetyDb()` twice.
   - Expected: no error and tables exist.

2. Insert point:
   - Insert valid location point.
   - Expected: row exists with `uploaded = 0`.

3. Mark uploaded:
   - Insert point, mark uploaded.
   - Expected: `uploaded = 1` and `uploaded_at` populated.

4. Queue retrieval:
   - Insert 3 unuploaded and 2 uploaded rows.
   - Expected: `getQueuedLocationPoints(10)` returns 3 unuploaded rows ordered by `created_at`.

5. Upload failure:
   - Mark failed with `NETWORK_TIMEOUT`.
   - Expected: `upload_attempt_count` increments and `last_upload_error` matches.

## Unit tests: `LocationBeaconService`

Use mocked Expo Location, network, DB, and API client.

1. `start()` with permission granted:
   - Expected: captures and sends one point immediately.
   - Expected: timer is set.

2. `start()` with permission denied:
   - Expected: controlled error.
   - Expected: no timer.

3. `getFreshPoint("periodic")`:
   - Expected: calls Expo Location once.
   - Expected: saves local point before upload.

4. Upload failure:
   - Mock API timeout.
   - Expected: point remains queued.

5. Duplicate timer prevention:
   - Call `start()` twice.
   - Expected: previous timer cleared and only one active timer.

6. `stop()`:
   - Expected: timer cleared and mode set to `stopped`.

## Unit tests: server validation

1. Valid upload:
   - POST valid body.
   - Expected: `200` or `201` and response includes `locationPointId`.

2. Invalid latitude:
   - POST `lat: 999`.
   - Expected: `400`.

3. Invalid longitude:
   - POST `lon: 999`.
   - Expected: `400`.

4. Missing source:
   - Expected: `400`.

5. Duplicate client point ID:
   - POST same point twice.
   - Expected: second response succeeds and references existing point.

6. GeoJSON order:
   - POST `{ lat: 44.8, lon: 20.4 }`.
   - Expected MongoDB coordinates `[20.4, 44.8]`.

## Integration tests

1. Mobile-to-server upload:
   - Start server with test MongoDB.
   - Call mobile API client with valid point.
   - Expected: server stores point and returns ID.

2. Latest-location fetch:
   - Insert multiple points for user.
   - GET latest.
   - Expected: most recent by `clientCreatedAt`.

3. Socket event:
   - Connect test socket client to dashboard room.
   - POST location.
   - Expected: socket receives `location:updated`.

4. Offline queue flush:
   - Simulate failed API.
   - Create queued points.
   - Restore API.
   - Call flush.
   - Expected: queued points marked uploaded.

## End-to-end/manual tests

1. Foreground sparse mode:
   - Open mobile app.
   - Start demo fast beacons.
   - Watch dashboard.
   - Expected: marker updates about every 15 seconds.

2. Stop beacons:
   - Tap stop.
   - Wait 30 seconds.
   - Expected: no new points.

3. Offline simulation:
   - Enable simulated offline.
   - Capture 3 points.
   - Expected: queued count increases.
   - Disable offline and flush.
   - Expected: queued count returns to 0 and dashboard receives points.

4. Permission denied:
   - Deny foreground location.
   - Expected: UI shows permission warning and no crash.

5. Poor accuracy:
   - Test indoors.
   - Expected: card shows high accuracy radius instead of hiding it.

# add acceptance criteria

## Feature-level acceptance criteria

1. `LocationBeaconService` exists at `apps/mobile/src/safety/location/LocationBeaconService.ts`.
2. The service exposes `start`, `stop`, `setMode`, `getMode`, `getLastPoint`, `getFreshPoint`, `sendPoint`, and `flushQueuedPoints`.
3. Mobile location permissions are requested through `locationPermissions.ts`, not inline in UI components.
4. SQLite migration creates `local_location_points` and `outbox_events`.
5. Every captured location point is persisted locally before upload is attempted.
6. Upload failures do not delete the local point.
7. Queued points can be flushed after connectivity returns.
8. The server exposes `POST /safety/location`.
9. The server validates coordinate bounds and rejects malformed location uploads.
10. MongoDB stores locations as GeoJSON `Point` using `[lon, lat]` order.
11. MongoDB has a `2dsphere` index on the location field.
12. Duplicate client point IDs are idempotent and do not create duplicate rows.
13. The web dashboard shows the latest location, timestamp, accuracy, source, and mode.
14. Socket updates refresh the dashboard without a page reload.
15. Demo mode can accelerate the interval to approximately 15 seconds.
16. SOS mode can switch the beacon interval to approximately 10 seconds.
17. Stopping the beacon service stops foreground timers and does not delete queued data.
18. Permission denial fails safely and does not crash the app.
19. Tests cover validation, local persistence, upload success/failure, duplicate upload, and dashboard update.
20. The implementation does not claim exact five-minute background delivery; it records actual timestamps and supports best-effort sparse delivery.

## Project-level acceptance criteria for this file

1. The original sparse-location-sharing intent is preserved.
2. The plan is expanded into actionable mobile, server, and web tasks.
3. Dependencies, interactions, risks, tests, and acceptance criteria are explicitly documented.
4. The future implementation agent can execute the feature without needing major additional research.
