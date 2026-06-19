# Feature 1: Sparse Location Sharing, Not Continuous

## Existing Solution Fit

Locatr already has location sharing, real-time updates, Mapbox, mobile/web/backend, and Socket.io. Keep its mapping/dashboard foundation and change location publishing behavior from “live continuous tracking” to “sparse beacons.”

## Custom Implementation

Build `LocationBeaconService`.

Modes:

```ts
type LocationMode =
  | "demo_fast"       // every 15 sec
  | "sparse_normal"   // every 5 min target
  | "battery_saver"   // 10-15 min
  | "sos_active"      // aggressive updates
  | "stationary"      // pause/reduce
  | "mesh_only";      // no backend; mesh envelopes only
```

For hackathon:

- Demo interval: 15 seconds.
- UI label: “Sparse 5-minute mode.”
- SOS interval: 5-10 seconds while active.
- Use `expo-location` first.
- Queue all points in SQLite.

Background note for agent: iOS and Android restrict exact background intervals, but for hackathon demo keep app foreground/armed or use a dev build. Android background apps can receive location updates only a few times per hour under normal background limits unless foreground-service-like behavior is used.

## Mobile Service

```ts
class LocationBeaconService {
  async start(intervalMs: number): Promise<void>;
  async stop(): Promise<void>;
  async getFreshPoint(source: LocationPoint["source"]): Promise<LocationPoint>;
  async sendPoint(point: LocationPoint): Promise<void>;
}
```

Behavior:

1. On app open, request foreground location.
2. Request background location only if available.
3. Start a periodic JS timer while foreground.
4. Register background location task for dev build.
5. Store every point locally first.
6. Try to upload.
7. If upload fails, keep in outbox.
8. On next network availability, flush queue.

Implementation details:

```ts
await Location.requestForegroundPermissionsAsync();
await Location.requestBackgroundPermissionsAsync();

const location = await Location.getCurrentPositionAsync({
  accuracy: Location.Accuracy.Balanced,
});
```

## Server Contract

```ts
POST /safety/location
{
  "lat": 44.8125,
  "lon": 20.4612,
  "accuracyMeters": 18,
  "source": "periodic",
  "batteryPct": 73,
  "networkState": "online",
  "createdAt": "..."
}
```

Use MongoDB GeoJSON `Point` storage:

```ts
const LocationPointSchema = new Schema({
  userId: { type: String, index: true },
  location: {
    type: { type: String, enum: ["Point"], default: "Point" },
    coordinates: { type: [Number], required: true }, // [lon, lat]
  },
  accuracyMeters: Number,
  speedMps: Number,
  headingDeg: Number,
  batteryPct: Number,
  networkState: String,
  source: String,
  createdAt: { type: Date, default: Date.now, index: true },
});

LocationPointSchema.index({ location: "2dsphere" });
LocationPointSchema.index({ userId: 1, createdAt: -1 });
```

## Files

```text
apps/mobile/src/safety/location/LocationBeaconService.ts
apps/mobile/src/safety/location/locationPermissions.ts
apps/mobile/src/safety/db/eventOutbox.ts
apps/server/src/modules/safety/controllers/location.controller.ts
apps/server/src/modules/safety/services/LocationService.ts
```

## Acceptance Criteria

- “Last sent location” card updates.
- Web map updates.
- Offline queue works.
- Demo can speed up interval.
