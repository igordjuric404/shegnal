You’re right: for the hackathon, the objective is not “ship a policy-perfect consumer app.” The objective is to **demonstrate the largest, most technically impressive safety surface area** with a believable architecture. I would still avoid building anything that turns into covert surveillance, but your revised direction is clear: **prototype fast, show mesh/offline, show multiple triggers, show anomaly ML, show audio streaming after distress, and leave compliance hardening for later.**

Below is an **agent-ready implementation plan**. It assumes the coding agent will fork **Locatr** as the base app, then add safety features as separate modules. Locatr is still the best base I found because it already has React Native + Expo + TypeScript mobile, Mapbox, a Next.js web dashboard, a Node/Express/TypeScript backend, MongoDB, Socket.io, Docker, and an MIT license. ([GitHub][1])

---

# 1. Hackathon target: what the judges should see

Build the demo around this story:

1. The app opens as a **Walk Companion** app: map, compass/weather/steps, route history.
2. User starts a walk. The app sends **sparse location pings**, not continuous tracking.
3. The safe contact opens the web dashboard and sees the user’s **last known location**.
4. Safe contact clicks **Request Fresh Location**. The phone updates once.
5. User deviates from a learned route. The system sends a **warning**, not SOS.
6. User triggers SOS via:

   * hidden UI gesture,
   * tap pattern,
   * voice phrase,
   * volume-button pattern,
   * Action Button/App Shortcut,
   * Apple Watch button if time allows.
7. SOS fans out through:

   * in-app socket/push,
   * SMS/Twilio,
   * Telegram bot,
   * WhatsApp sandbox/template,
   * voice call to safe contact,
   * mock “police/dispatcher” call.
8. User turns off internet. SOS still propagates through **nearby app devices via mesh relay**.
9. After SOS, the victim phone starts **one-way audio streaming** to the safe-contact dashboard.
10. If no network is available, audio is recorded locally and uploaded later.

That is the winning hackathon demo.

---

# 2. Use Locatr as the base, not a greenfield app

## Main base

Use **Locatr**:

* `apps/mobile`: React Native + Expo + TypeScript + Mapbox.
* `apps/web`: Next.js dashboard.
* `apps/server`: Node.js + Express + TypeScript + MongoDB.
* Infrastructure already includes Socket.io and Docker. ([GitHub][1])

This is a much better base than a tiny SOS-only app because your idea needs **mobile + backend + safe-contact dashboard + real-time events + maps**.

## Reference repos to borrow ideas from

Use these as reference, not as the main fork:

| Repo / library                        | Why it matters                                                                                                                                                                                                                                              |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vani**                              | React Native offline-first emergency app with SOS via SMS, GPS link, countdown confirmation, and offline behavior. Useful for SOS/offline UX. ([GitHub][2])                                                                                                 |
| **Silent SOS**                        | React Native/Expo + Firebase emergency alert app with SMS/location/siren-like features. Useful for quick safety UI patterns. ([GitHub][3])                                                                                                                  |
| **Bridgefy React Native SDK**         | Cross-platform offline Bluetooth mesh SDK for iOS/Android. This is the most impressive “offline mesh” route if integration works quickly. ([GitHub][4])                                                                                                     |
| **Google Nearby Connections wrapper** | Android-oriented React Native wrapper for Nearby Connections; useful as a fallback/experimental Android mesh transport. The wrapper even exposes byte, file, and stream payload-style APIs, but it is old and will likely need modernization. ([GitHub][5]) |
| **Apple Multipeer Connectivity**      | Native iOS framework for nearby discovery and communication with messages, streams, and resources. Best iOS-native fallback for mesh if Bridgefy is not usable. ([Apple Developer][6])                                                                      |

---

# 3. Hackathon architecture

```text
apps/mobile
  React Native / Expo dev build
  - Walk Companion UI
  - Sparse location beacons
  - SOS/warning state machine
  - Trigger engine
  - Mesh relay engine
  - Audio stream engine
  - Local offline queue
  - Route anomaly evaluator

apps/web
  Next.js safe-contact dashboard
  - Live map
  - Last-known location
  - Request location
  - Alert timeline
  - Audio listener
  - Delivery-channel status
  - Mesh-delivered badge

apps/server
  Node/Express/TypeScript
  - Auth/user/safe-contact APIs
  - Location APIs
  - Alert APIs
  - Delivery gateway
  - LiveKit token service
  - Telegram/Twilio/WhatsApp adapters
  - Mesh ingest endpoint
  - Anomaly evaluator
  - Socket.io event bus

External services
  - Mapbox for maps/map matching
  - MongoDB for users/location/alerts
  - LiveKit for audio streaming
  - Twilio for SMS + voice call
  - Telegram Bot API
  - WhatsApp Cloud/Twilio sandbox
  - Bridgefy / Nearby / Multipeer for mesh
```

Use **Expo development builds**, not Expo Go. Expo TaskManager has explicit limitations in Expo Go: it is unavailable on Android and does not support background execution on iOS inside Expo Go. ([Expo Documentation][7])

---

# 4. Install plan

In the Locatr repo:

```bash
git clone <your-fork-of-locatr>
cd locatr
yarn install
git checkout -b feature/safety-hackathon
```

Mobile packages:

```bash
cd apps/mobile

yarn add \
  expo-location \
  expo-task-manager \
  expo-notifications \
  expo-sqlite \
  expo-secure-store \
  expo-sensors \
  expo-haptics \
  expo-sms \
  expo-audio \
  @livekit/react-native \
  @picovoice/porcupine-react-native \
  @picovoice/rhino-react-native \
  react-native-volume-manager \
  react-native-uuid \
  h3-js \
  @turf/helpers \
  @turf/point-to-line-distance \
  @turf/nearest-point-on-line \
  tweetnacl \
  tweetnacl-util
```

Server packages:

```bash
cd apps/server

yarn add \
  twilio \
  axios \
  node-telegram-bot-api \
  livekit-server-sdk \
  h3-js \
  @turf/turf \
  nanoid
```

Optional mesh packages:

```bash
cd apps/mobile

# Try Bridgefy first if SDK setup/API key is available.
yarn add bridgefy-react-native

# Android fallback, likely needs native modernization.
yarn add react-native-google-nearby-connection

# Generic BLE fallback.
yarn add react-native-ble-manager
```

LiveKit’s React Native SDK is intended for realtime audio/video/data features in React Native, and the LiveKit Node server SDK is used to create/manage rooms and generate access tokens from the backend. ([GitHub][8])

---

# 5. Repository structure to add

Create these modules:

```text
apps/mobile/src/safety/
  index.ts
  types.ts
  config.ts

  db/
    safetyDb.ts
    migrations.ts
    eventOutbox.ts
    meshStore.ts
    routeStore.ts

  location/
    LocationBeaconService.ts
    LocationRequestService.ts
    locationPermissions.ts

  alerts/
    AlertStateMachine.ts
    AlertApi.ts
    AlertComposer.ts
    DeliveryStatusStore.ts

  triggers/
    TriggerRegistry.ts
    HiddenGestureTrigger.ts
    TapPatternTrigger.ts
    VolumeButtonTrigger.ts
    VoicePhraseTrigger.ts
    ShortcutDeepLinkTrigger.ts
    WatchTrigger.ts
    TriggerDebugOverlay.tsx

  mesh/
    MeshService.ts
    MeshEnvelope.ts
    transports/
      MeshTransport.ts
      MockMeshTransport.ts
      BridgefyTransport.ts
      NearbyConnectionsTransport.android.ts
      MultipeerTransport.ios.ts

  audio/
    AudioStreamService.ts
    AudioRecorderFallback.ts
    LiveKitClient.ts

  anomaly/
    RouteTrainer.ts
    RouteAnomalyDetector.ts
    DemoRouteSeeder.ts
    anomalyScoring.ts

  ui/
    WalkCompanionHome.tsx
    HiddenSafetyPanel.tsx
    SOSCountdown.tsx
    SafeContactsScreen.tsx
    TriggerSettingsScreen.tsx
    DemoControlPanel.tsx
```

Server:

```text
apps/server/src/modules/safety/
  safety.routes.ts
  safety.types.ts

  models/
    SafeContact.model.ts
    LocationPoint.model.ts
    Alert.model.ts
    DeliveryAttempt.model.ts
    RouteProfile.model.ts
    MeshEnvelope.model.ts

  controllers/
    location.controller.ts
    alert.controller.ts
    contact.controller.ts
    mesh.controller.ts
    anomaly.controller.ts
    livekit.controller.ts

  services/
    AlertService.ts
    DeliveryGateway.ts
    LocationService.ts
    SafeContactService.ts
    MeshIngestService.ts
    AnomalyService.ts
    LiveKitTokenService.ts

  channels/
    PushChannel.ts
    SocketChannel.ts
    TwilioSmsChannel.ts
    TwilioVoiceChannel.ts
    TelegramChannel.ts
    WhatsAppChannel.ts
    EmailChannel.ts
    MockPoliceChannel.ts
```

Web:

```text
apps/web/src/features/safety/
  pages/SafetyDashboard.tsx
  components/LiveMap.tsx
  components/AlertTimeline.tsx
  components/LocationRequestButton.tsx
  components/DeliveryMatrix.tsx
  components/AudioListener.tsx
  components/MeshBadge.tsx
  hooks/useSafetySocket.ts
  hooks/useAlertAudioRoom.ts
```

---

# 6. Shared types

Create `apps/mobile/src/safety/types.ts` and mirror server equivalents.

```ts
export type AlertType = "warning" | "sos";

export type AlertReason =
  | "manual_hidden_ui"
  | "tap_pattern"
  | "volume_pattern"
  | "voice_phrase"
  | "app_shortcut"
  | "action_button"
  | "apple_watch"
  | "route_anomaly"
  | "safe_contact_request"
  | "missed_checkin"
  | "mesh_relay_test";

export type LocationPoint = {
  id: string;
  userId: string;
  lat: number;
  lon: number;
  accuracyMeters?: number;
  speedMps?: number;
  headingDeg?: number;
  batteryPct?: number;
  networkState?: "online" | "offline" | "poor" | "mesh_only";
  source:
    | "periodic"
    | "fresh_request"
    | "sos"
    | "anomaly"
    | "mesh"
    | "watch"
    | "manual";
  createdAt: string;
};

export type SafetyAlert = {
  id: string;
  userId: string;
  type: AlertType;
  reason: AlertReason;
  status: "pending" | "active" | "cancelled" | "resolved";
  lastLocation?: LocationPoint;
  confidence?: number;
  createdAt: string;
  activatedAt?: string;
  cancelledAt?: string;
  resolvedAt?: string;
  audioRoomName?: string;
  sourceTransport?: "internet" | "sms" | "mesh" | "local";
};

export type MeshEnvelope = {
  protocolVersion: "safewalk.mesh.v1";
  id: string;
  originUserId: string;
  alertId?: string;
  kind: "sos" | "warning" | "location_point" | "ack" | "relay_ping";
  priority: 1 | 2 | 3 | 4 | 5;
  createdAt: string;
  expiresAt: string;
  hopLimit: number;
  hopCount: number;
  payload: Record<string, unknown>;
  signature?: string;
};

export type DeliveryChannel =
  | "socket"
  | "push"
  | "sms"
  | "whatsapp"
  | "telegram"
  | "email"
  | "voice_call"
  | "mesh"
  | "mock_police";

export type DeliveryAttempt = {
  id: string;
  alertId: string;
  contactId?: string;
  channel: DeliveryChannel;
  status: "queued" | "sent" | "delivered" | "failed" | "acknowledged";
  providerMessageId?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
};
```

---

# 7. Backend API contract

Add these endpoints under `/api/v1/safety`.

```ts
POST   /contacts
GET    /contacts
PATCH  /contacts/:id
DELETE /contacts/:id

POST   /location
GET    /location/latest/:userId
POST   /location/request

POST   /alerts/warning
POST   /alerts/sos
GET    /alerts/:id
PATCH  /alerts/:id/cancel
PATCH  /alerts/:id/resolve
POST   /alerts/:id/ack

POST   /alerts/:id/delivery/retry

POST   /mesh/ingest
POST   /mesh/ack

POST   /anomaly/train
POST   /anomaly/evaluate
GET    /anomaly/profile/:userId

POST   /livekit/alert/:alertId/publisher-token
POST   /livekit/alert/:alertId/subscriber-token

POST   /demo/seed-route
POST   /demo/mock-police-call
```

Socket.io events:

```ts
// mobile -> server
"location:update"
"alert:sos"
"alert:warning"
"mesh:ingest"
"audio:started"
"audio:ended"

// server -> mobile
"location:request"
"alert:cancel"
"trigger:test"
"demo:force-anomaly"

// server -> web
"location:updated"
"alert:created"
"alert:delivery-updated"
"alert:audio-started"
"alert:mesh-relayed"
"anomaly:detected"
```

---

# 8. Data models

Use MongoDB GeoJSON points and add a `2dsphere` index for location queries. MongoDB supports `2dsphere` geospatial indexes for queries on spherical surfaces using GeoJSON-style data. ([MongoDB][9])

```ts
// LocationPoint.model.ts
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

```ts
// Alert.model.ts
const AlertSchema = new Schema({
  userId: { type: String, index: true },
  type: { type: String, enum: ["warning", "sos"], index: true },
  reason: String,
  status: {
    type: String,
    enum: ["pending", "active", "cancelled", "resolved"],
    default: "active",
    index: true,
  },
  lastLocationPointId: String,
  sourceTransport: String,
  confidence: Number,
  audioRoomName: String,
  createdAt: { type: Date, default: Date.now, index: true },
  activatedAt: Date,
  cancelledAt: Date,
  resolvedAt: Date,
});
```

```ts
// RouteProfile.model.ts
const RouteProfileSchema = new Schema({
  userId: { type: String, index: true },
  name: String,
  routeKind: {
    type: String,
    enum: ["home_work", "work_home", "custom", "demo"],
  },
  timeBuckets: [String], // e.g. ["weekday_morning", "weekday_evening"]
  h3Cells: [String],
  corridorGeoJson: Schema.Types.Mixed,
  sampleCount: Number,
  lastTrainedAt: Date,
});
```

---

# 9. Local offline database

Use `expo-sqlite` for persistent offline queues. Expo SQLite supports app-local databases and can be configured with SQLCipher through its config plugin if you want encryption later. ([Expo Documentation][10]) Use `expo-secure-store` for secrets/tokens/mesh keys because it provides encrypted local key-value storage. ([Expo Documentation][11])

Create tables:

```sql
CREATE TABLE IF NOT EXISTS outbox_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS local_location_points (
  id TEXT PRIMARY KEY,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  accuracy_m REAL,
  source TEXT NOT NULL,
  uploaded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mesh_seen (
  envelope_id TEXT PRIMARY KEY,
  first_seen_at TEXT NOT NULL,
  forwarded INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS route_samples (
  id TEXT PRIMARY KEY,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  h3_cell TEXT,
  speed_mps REAL,
  heading_deg REAL,
  time_bucket TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trigger_config (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

---

# 10. Implementation phases for the coding agent

## Phase 0 — Make the demo controllable

Add a hidden **Demo Control Panel**:

```text
Hidden path:
Walk Companion screen → tap app title 7 times → enter 0000 → Demo Control Panel
```

Demo controls:

* Set location beacon interval: `15 sec / 60 sec / 5 min`.
* Toggle internet simulation: `online / poor / offline / mesh only`.
* Trigger warning.
* Trigger SOS.
* Trigger fake anomaly.
* Start/stop audio stream.
* Send mesh relay test.
* Call mock police number.
* Reset demo database.
* Seed demo route.

This is essential. Hackathon demos fail when you depend on real background timing.

---

## Phase 1 — Core sparse location

Use `expo-location` initially. Expo Location is the correct starting API for location permissions, current position, tracking, and geofencing in Expo/React Native. ([Expo Documentation][12])

Mobile implementation:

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

Hackathon shortcut:

* Use `15 seconds` in demo mode.
* Label production setting as “5 minutes.”
* Show “Battery Saver Sparse Mode” in UI.

Implementation details:

```ts
await Location.requestForegroundPermissionsAsync();
await Location.requestBackgroundPermissionsAsync();

const location = await Location.getCurrentPositionAsync({
  accuracy: Location.Accuracy.Balanced,
});
```

Server:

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

Acceptance criteria:

* Mobile app shows last sent timestamp.
* Web dashboard updates marker.
* If network is disabled, points accumulate locally.
* When network returns, queued points upload.

---

## Phase 2 — Safe contacts and location request

Use Locatr’s existing real-time foundation with Socket.io. Also add Expo Notifications for push tokens; Expo Notifications supports push tokens and foreground/background notification listeners. ([Expo Documentation][13])

Backend flow:

```text
Safe contact clicks Request Location
  → POST /safety/location/request
  → server writes LocationRequest record
  → server emits socket event to mobile if connected
  → server also sends push notification/data payload
  → mobile receives request
  → mobile gets fresh location
  → mobile posts location
  → server updates dashboard
```

Request payload:

```ts
type LocationRequest = {
  id: string;
  requesterContactId: string;
  targetUserId: string;
  status: "pending" | "fulfilled" | "expired" | "failed";
  createdAt: string;
  expiresAt: string;
};
```

Mobile service:

```ts
class LocationRequestService {
  subscribeToSocketRequests(): void;
  subscribeToPushRequests(): void;
  async handleRequest(requestId: string): Promise<void>;
}
```

Acceptance criteria:

* Web dashboard button instantly shows either:

  * “Fresh location received,” or
  * “Showing last known location.”
* Mobile logs the request in hidden panel.
* Demo can run with both apps foregrounded via socket even if push setup is incomplete.

---

## Phase 3 — SOS/warning state machine

Implement a single state machine used by all triggers.

```ts
type AlertState =
  | "idle"
  | "warning_pending"
  | "warning_sent"
  | "sos_countdown"
  | "sos_active"
  | "sos_cancelled"
  | "sos_resolved";

class AlertStateMachine {
  async sendWarning(reason: AlertReason, confidence?: number): Promise<void>;
  async startSOS(reason: AlertReason, options?: { countdownSec?: number }): Promise<void>;
  async confirmSOS(reason: AlertReason): Promise<void>;
  async cancelSOS(pin?: string): Promise<void>;
  async resolveSOS(): Promise<void>;
}
```

Important hackathon behavior:

* Warning: sends location + explanation, no siren/audio.
* SOS: sends location + starts delivery waterfall + starts audio stream.
* Countdown: 5 seconds by default; can be disabled in demo panel.
* Duress PIN: entering fake cancel PIN cancels UI but keeps alert active.

Acceptance criteria:

* All triggers call `AlertStateMachine.startSOS(...)`.
* Anomaly calls `sendWarning(...)`.
* Web dashboard shows alert timeline.

---

## Phase 4 — Multi-channel alert delivery

Backend `DeliveryGateway`:

```ts
class DeliveryGateway {
  async fanOutAlert(alert: SafetyAlert): Promise<void> {
    await this.socket.send(alert);
    await this.push.send(alert);
    await this.sms.send(alert);
    await this.telegram.send(alert);
    await this.whatsapp.send(alert);
    await this.voiceCall.send(alert);
    if (alert.type === "sos") {
      await this.mockPolice.call(alert);
    }
  }
}
```

Recommended hackathon channel order:

1. Socket.io dashboard.
2. Push notification.
3. Twilio SMS.
4. Telegram bot.
5. WhatsApp sandbox/template.
6. Twilio voice call.
7. Mock police/dispatcher call.

Twilio is the easiest backend SMS and voice-call option; Twilio’s docs cover programmatic SMS through Programmable Messaging and outbound calls through Programmable Voice. ([Twilio][14]) Telegram Bot API is an HTTP interface for bots, so it is easy to integrate for demo notifications. ([core.telegram.org][15]) WhatsApp Business/Cloud or Twilio WhatsApp works for demos, but outbound notification messages generally need approved templates or sandbox setup. ([Twilio][16])

Message format:

```text
SOS from Ana
Reason: tap pattern
Location: https://maps.google.com/?q=44.8125,20.4612
Accuracy: 18m
Battery: 73%
Audio: <dashboard link>
Alert ID: abc123
Acknowledge: <link>
```

Server `.env`:

```env
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
TWILIO_SAFE_CONTACT_NUMBER=

TELEGRAM_BOT_TOKEN=
TELEGRAM_SAFE_CHAT_ID=

WHATSAPP_PROVIDER=twilio
WHATSAPP_FROM=whatsapp:+14155238886
WHATSAPP_TO=whatsapp:+...

MOCK_POLICE_NUMBER=
```

Acceptance criteria:

* Delivery matrix in web dashboard shows per-channel status.
* At least SMS + Telegram + voice call work live.
* WhatsApp can be marked “sandbox sent” if configured.

---

## Phase 5 — Victim-started one-way audio stream

Use **LiveKit** for the impressive version. The mobile app publishes microphone audio after SOS; the safe-contact dashboard subscribes. LiveKit’s React Native SDK supports realtime audio/video/data features, and the server SDK is designed for room management and access-token generation. ([GitHub][8])

Backend:

```ts
POST /safety/livekit/alert/:alertId/publisher-token
POST /safety/livekit/alert/:alertId/subscriber-token
```

Room naming:

```ts
const roomName = `sos_${alertId}`;
```

Publisher grant:

```ts
{
  roomJoin: true,
  room: roomName,
  canPublish: true,
  canSubscribe: false
}
```

Subscriber grant:

```ts
{
  roomJoin: true,
  room: roomName,
  canPublish: false,
  canSubscribe: true
}
```

Mobile:

```ts
class AudioStreamService {
  async startForAlert(alertId: string): Promise<void> {
    const token = await api.getPublisherToken(alertId);
    await livekit.connect(LIVEKIT_URL, token);
    await livekit.publishMicrophone({ audioOnly: true });
    await api.notifyAudioStarted(alertId);
  }

  async stop(): Promise<void> {
    await livekit.disconnect();
  }
}
```

Web:

```ts
function AudioListener({ alertId }: { alertId: string }) {
  // fetch subscriber token
  // connect to room
  // subscribe to remote audio track
  // render "Listening live" status
}
```

Offline fallback:

Use `expo-audio` or native audio recording to record chunks locally. Expo’s newer audio module provides recording APIs and config plugin support. ([Expo Documentation][17])

Fallback behavior:

```text
SOS active
  → Try LiveKit
  → If no internet, record encrypted 15-second chunks
  → Store chunk metadata in SQLite
  → Upload chunks when online
```

Acceptance criteria:

* During SOS, dashboard plays phone microphone audio.
* If LiveKit fails, app records local audio and shows “queued evidence chunks.”
* Stopping/resolving alert stops stream.

---

## Phase 6 — Mesh relay offline network

This is one of the most impressive hackathon differentiators.

## Recommended implementation ladder

### Option A: Bridgefy first

Bridgefy’s React Native SDK is designed to add offline communication via Bluetooth mesh networks on Android and iOS. ([GitHub][4]) Use this if setup/API key is available fast.

### Option B: Android Nearby Connections fallback

Google Nearby Connections is a peer-to-peer API for discovery, connection, and data exchange with nearby devices regardless of network connectivity. ([Google for Developers][18]) The React Native wrapper exists but is old and Android-heavy; use only if the agent can patch it quickly. ([GitHub][5])

### Option C: iOS native Multipeer fallback

Apple Multipeer Connectivity supports discovery and communication with nearby devices using messages, streams, and resources. ([Apple Developer][6]) Implement a thin Swift native module if Bridgefy fails.

### Option D: Mock mesh fallback for demo

If real mesh breaks, implement `MockMeshTransport` using local Socket.io rooms or LAN discovery and label it “mesh simulation.” Keep the same `MeshTransport` interface so real mesh can be swapped in.

---

## Mesh protocol

```ts
export interface MeshTransport {
  start(config: MeshStartConfig, onEnvelope: (env: MeshEnvelope) => void): Promise<void>;
  stop(): Promise<void>;
  broadcast(env: MeshEnvelope): Promise<void>;
  sendToPeer(peerId: string, env: MeshEnvelope): Promise<void>;
  getPeers(): Promise<MeshPeer[]>;
}

export type MeshPeer = {
  id: string;
  displayName?: string;
  rssi?: number;
  transport: "bridgefy" | "nearby" | "multipeer" | "ble" | "mock";
};
```

Envelope:

```ts
const envelope: MeshEnvelope = {
  protocolVersion: "safewalk.mesh.v1",
  id: uuid.v4().toString(),
  originUserId,
  alertId,
  kind: "sos",
  priority: 5,
  createdAt: new Date().toISOString(),
  expiresAt: addMinutes(new Date(), 10).toISOString(),
  hopLimit: 4,
  hopCount: 0,
  payload: {
    userDisplayName,
    lat,
    lon,
    accuracyMeters,
    reason,
    message: "SOS triggered. Relay if internet is available.",
  },
  signature,
};
```

Relay algorithm:

```ts
async function onMeshEnvelopeReceived(env: MeshEnvelope) {
  if (await meshStore.hasSeen(env.id)) return;
  await meshStore.markSeen(env.id);

  if (isExpired(env.expiresAt)) return;

  if (await NetworkService.hasInternet()) {
    await api.post("/safety/mesh/ingest", env);
  }

  if (env.hopCount < env.hopLimit) {
    const forwarded = { ...env, hopCount: env.hopCount + 1 };
    await delay(randomBetween(300, 1500));
    await meshTransport.broadcast(forwarded);
  }

  if (env.kind === "sos") {
    showLocalRelayNotification(env);
  }
}
```

Server mesh ingest:

```ts
POST /safety/mesh/ingest
{
  "protocolVersion": "safewalk.mesh.v1",
  "id": "...",
  "originUserId": "...",
  "kind": "sos",
  "payload": {
    "lat": 44.8125,
    "lon": 20.4612,
    "reason": "tap_pattern"
  }
}
```

Server behavior:

1. Dedupe by envelope ID.
2. If alert does not exist, create alert with `sourceTransport = "mesh"`.
3. Create delivery attempt with channel `mesh`.
4. Fan out to normal channels.
5. Emit `alert:mesh-relayed` to dashboard.

Demo setup:

```text
Device A: victim phone
  - internet OFF
  - Bluetooth ON
  - app open / armed
  - triggers SOS

Device B: relay phone
  - internet ON
  - Bluetooth ON
  - app open
  - receives mesh envelope
  - forwards to backend

Laptop web dashboard:
  - receives alert
  - shows "Delivered via mesh relay"
```

Acceptance criteria:

* Victim device with internet disabled can trigger SOS.
* Relay device receives envelope.
* Backend receives `/mesh/ingest`.
* Dashboard shows mesh badge.
* Twilio/Telegram sends from server after relay.

---

# 11. Feature-by-feature implementation plan

## Feature 1 — Sparse location sharing, not continuous

### Existing solution fit

Locatr already has location sharing, real-time updates, Mapbox, mobile/web/backend, and Socket.io. ([GitHub][1]) Keep its mapping/dashboard foundation and change location publishing behavior from “live continuous tracking” to “sparse beacons.”

### Custom implementation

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

* Demo interval: 15 seconds.
* UI label: “Sparse 5-minute mode.”
* SOS interval: 5–10 seconds while active.
* Use `expo-location` first.
* Queue all points in SQLite.

Background note for agent: iOS and Android restrict exact background intervals, but for hackathon demo keep app foreground/armed or use a dev build. Android background apps can receive location updates only a few times per hour under normal background limits unless foreground-service-like behavior is used. ([Android Developers][19])

### Files

```text
apps/mobile/src/safety/location/LocationBeaconService.ts
apps/mobile/src/safety/location/locationPermissions.ts
apps/mobile/src/safety/db/eventOutbox.ts
apps/server/src/modules/safety/controllers/location.controller.ts
apps/server/src/modules/safety/services/LocationService.ts
```

### Acceptance criteria

* “Last sent location” card updates.
* Web map updates.
* Offline queue works.
* Demo can speed up interval.

---

## Feature 2 — ML/anomaly detection for usual routes

### Existing solution fit

Use Mapbox Map Matching or Valhalla if you want road-snapped routes. Mapbox Map Matching snaps noisy phone GPS traces to roads, while Valhalla is open source and includes map matching over OpenStreetMap data. ([Mapbox][20]) For hackathon speed, do not overbuild this. Use H3 + Turf.

H3 gives a hexagonal geospatial grid; h3-js is available for JavaScript/Node. ([GitHub][21]) Turf has point-to-line distance and nearest-point-on-line utilities for route-corridor scoring. ([turfjs.org][22])

### Custom hackathon algorithm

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

### Demo shortcut

Add `DemoRouteSeeder.ts`:

* Seed one “normal route” as GeoJSON.
* Button: “Simulate normal commute.”
* Button: “Simulate deviation.”
* Web dashboard shows route corridor in green and deviation point in red.
* Warning message: “Ana is 740m away from usual Thursday evening route.”

### Files

```text
apps/mobile/src/safety/anomaly/RouteTrainer.ts
apps/mobile/src/safety/anomaly/RouteAnomalyDetector.ts
apps/mobile/src/safety/anomaly/DemoRouteSeeder.ts
apps/server/src/modules/safety/services/AnomalyService.ts
apps/server/src/modules/safety/controllers/anomaly.controller.ts
```

### Acceptance criteria

* Normal route produces no warning.
* Deviated point produces warning.
* Dashboard shows “warning, not distress.”
* Safe contact receives a non-SOS notification.

---

## Feature 3 — Location request at any time

### Existing solution fit

Use Locatr’s Socket.io + backend + web dashboard. Add push as fallback. Expo Notifications supports obtaining device push tokens and notification listeners. ([Expo Documentation][13])

### Custom implementation

Backend:

```ts
POST /safety/location/request
```

Request body:

```json
{
  "targetUserId": "user_123",
  "requesterContactId": "contact_456"
}
```

Server:

```ts
socket.to(targetUserId).emit("location:request", { requestId });
await push.send(targetUserId, {
  type: "LOCATION_REQUEST",
  requestId,
});
```

Mobile:

```ts
async function handleLocationRequest(requestId: string) {
  const point = await LocationBeaconService.getFreshPoint("fresh_request");
  await AlertApi.postLocation(point);
  await AlertApi.fulfillLocationRequest(requestId, point.id);
}
```

### Demo shortcut

Because push setup can waste hackathon time, ensure socket path works when app is open.

### Acceptance criteria

* Safe contact clicks button.
* Victim phone receives event.
* Fresh point appears on dashboard.
* If phone is offline, dashboard displays last-known location and timestamp.

---

## Feature 4 — Secret/disguised everyday app

### Hackathon decision

Use **Walk Companion**, not Compass-only. It naturally justifies:

* location,
* route history,
* motion sensors,
* watch integration,
* check-ins,
* “walking safety.”

### UI plan

Default visible app:

```text
Home:
  - “Today’s Walk”
  - map preview
  - compass heading
  - distance walked
  - weather card
  - route notes
  - battery-friendly location mode
```

Hidden safety access:

```text
Tap app title 7 times → PIN modal
or
Long press compass needle 3 seconds → HiddenSafetyPanel
```

Safety panel:

* safe contacts,
* triggers,
* test warning,
* test SOS,
* demo route,
* mesh status,
* audio stream status.

### Files

```text
apps/mobile/src/safety/ui/WalkCompanionHome.tsx
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
apps/mobile/src/safety/triggers/HiddenGestureTrigger.ts
```

### Acceptance criteria

* App looks ordinary at first glance.
* Hidden panel opens reliably.
* SOS can be triggered from hidden panel.

---

## Feature 5 — Smartwatch integration, starting with Apple Watch

### Existing solution fit

React Native cannot directly write the Watch app UI. The common pattern is native SwiftUI/WatchKit app + WatchConnectivity bridge. The `react-native-watch-connectivity` docs explicitly note that it lets the React Native iOS app communicate with a Watch app written in Obj-C/Swift, not write the Watch app in React Native. ([GitHub][23]) Expo Apple Targets can generate native Apple targets while keeping Expo’s generated-native workflow; it supports targets such as widgets and app extensions, and requires modern Xcode/Expo SDK versions. ([GitHub][24])

### Hackathon implementation

Build a minimal SwiftUI Watch target:

```text
Watch screen:
  - “Start Walk”
  - “Check In”
  - hidden long press / red SOS button
```

Watch → iPhone:

```swift
WCSession.default.sendMessage([
  "type": "SOS",
  "reason": "apple_watch",
  "createdAt": ISO8601DateFormatter().string(from: Date())
], replyHandler: nil)
```

iPhone bridge:

```ts
WatchTrigger.onMessage((message) => {
  if (message.type === "SOS") {
    AlertStateMachine.startSOS("apple_watch");
  }
});
```

### Demo shortcut

If no real Apple Watch:

* Use Watch simulator.
* Or show a “Watch simulator” panel inside the mobile app that sends the same event.

### Files

```text
targets/watch/
  WatchApp.swift
  ContentView.swift
  WatchConnectivityManager.swift

apps/mobile/src/safety/triggers/WatchTrigger.ts
```

### Acceptance criteria

* Watch button triggers SOS on phone.
* Dashboard reason shows `apple_watch`.
* If Watch integration is too slow, the app has a Watch-simulator trigger.

---

## Feature 6 — Haptic/tap-pattern trigger

### Existing solution fit

Use accelerometer, not haptics. Expo Sensors exposes accelerometer readings for React Native/Expo. ([Expo Documentation][25]) For simple shake detection, `react-native-shake` exists, but a custom tap pattern is more impressive. ([GitHub][26])

### Custom implementation

Record pattern:

```text
User taps phone:
  quick quick quick pause slow slow slow
App stores time intervals and acceleration peaks.
```

Detection:

1. Start accelerometer listener when app is armed.
2. Compute magnitude:

```ts
magnitude = sqrt(x*x + y*y + z*z)
```

3. Detect peaks above threshold.
4. Convert peaks into intervals.
5. Compare with stored pattern using tolerance or dynamic time warping.
6. If match confidence > threshold, start SOS.

Pattern type:

```ts
type TapPatternConfig = {
  intervalsMs: number[];
  peakMagnitudes: number[];
  toleranceRatio: number; // e.g. 0.35
  minPeakMagnitude: number;
};
```

Matching:

```ts
function matchesPattern(observed: number[], expected: number[], toleranceRatio = 0.35) {
  if (observed.length !== expected.length) return false;

  return observed.every((value, i) => {
    const expectedValue = expected[i];
    const delta = Math.abs(value - expectedValue);
    return delta <= expectedValue * toleranceRatio;
  });
}
```

### Hackathon tuning

* Add “Record Pattern” screen.
* Add “Sensitivity” slider.
* Add trigger debug overlay showing detected taps.
* Arm only while app is foreground or “walk started.”

### Files

```text
apps/mobile/src/safety/triggers/TapPatternTrigger.ts
apps/mobile/src/safety/ui/TriggerSettingsScreen.tsx
apps/mobile/src/safety/triggers/TriggerDebugOverlay.tsx
```

### Acceptance criteria

* User records custom tap pattern.
* Trigger works through pocket/clothing in demo.
* False positives reduced by requiring full sequence.

---

## Feature 7 — Native Action Button / App Shortcut trigger

### Existing solution fit

Apple App Intents/App Shortcuts can expose app actions to system surfaces, including Siri, Shortcuts, and the iPhone Action Button on supported devices. ([Apple Developer][27])

### Hackathon implementation

Create iOS native App Intent:

```swift
import AppIntents

struct SendSOSIntent: AppIntent {
    static var title: LocalizedStringResource = "Send Safety Alert"
    static var description = IntentDescription("Sends a safety SOS alert.")

    func perform() async throws -> some IntentResult {
        let defaults = UserDefaults(suiteName: "group.com.yourapp.safety")
        defaults?.set("action_button", forKey: "pending_safety_trigger")
        defaults?.set(Date().timeIntervalSince1970, forKey: "pending_safety_trigger_ts")
        return .result()
    }
}
```

Expose shortcut:

```swift
struct SafetyShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: SendSOSIntent(),
            phrases: [
                "Send safety alert with \(.applicationName)",
                "Start safe walk with \(.applicationName)"
            ],
            shortTitle: "Safety Alert",
            systemImageName: "location.fill"
        )
    }
}
```

React Native side:

```ts
class ShortcutDeepLinkTrigger {
  async pollPendingNativeTrigger() {
    const pending = await NativeSafetyIntent.getPendingTrigger();
    if (pending === "action_button") {
      await AlertStateMachine.startSOS("action_button");
      await NativeSafetyIntent.clearPendingTrigger();
    }
  }
}
```

### Faster fallback

If native App Intent is slow:

* Create deep link: `safewalk://sos?action=action_button`.
* User can run an Apple Shortcut that opens the deep link.
* The Action Button can run that Shortcut.

### Files

```text
ios/<AppName>/SafetyIntents/SendSOSIntent.swift
ios/<AppName>/SafetyIntents/SafetyShortcuts.swift
apps/mobile/src/safety/triggers/ShortcutDeepLinkTrigger.ts
```

### Acceptance criteria

* App Shortcut appears in Shortcuts.
* Trigger writes pending event.
* React Native picks it up and starts SOS.
* Demo can use Siri/Shortcut if Action Button hardware is unavailable.

---

## Feature 8 — Volume button trigger

### Existing solution fit

Use `react-native-volume-manager`. It can observe volume changes from React Native on iOS and Android. ([GitHub][28]) iOS does not expose arbitrary direct hardware button events, but volume changes can be observed through AVAudioSession `outputVolume`; Apple documents that `outputVolume` can be observed and that only the user directly sets system volume. ([Apple Developer][29])

### Hackathon implementation

```ts
class VolumeButtonTrigger {
  private presses: number[] = [];

  async start() {
    await VolumeManager.setVolume(0.5);
    VolumeManager.addVolumeListener(({ volume }) => {
      const now = Date.now();
      this.presses.push(now);
      this.presses = this.presses.filter((t) => now - t < 1200);

      if (this.presses.length >= 3) {
        AlertStateMachine.startSOS("volume_pattern");
        this.presses = [];
      }

      // reset to midpoint so repeated presses remain detectable
      VolumeManager.setVolume(0.5);
    });
  }
}
```

### Hackathon caveats

* Works best foreground/armed.
* May affect actual system volume.
* For demo, show visual “volume press detected” overlay.

### Acceptance criteria

* Three quick volume presses trigger SOS.
* Dashboard reason shows `volume_pattern`.

---

## Feature 9 — Voice-activated custom phrase

### Existing solution fit

Use Picovoice Porcupine for offline wake-word detection. Its React Native binding handles microphone capture and realtime keyword detection. ([picovoice.ai][30]) Use Rhino for offline speech-to-intent if you want a second-stage custom intent recognizer. ([picovoice.ai][31])

### Hackathon implementation

Two levels:

#### Level 1: wake phrase only

Phrase: “blue umbrella” or “start my walk.”

```ts
class VoicePhraseTrigger {
  async start() {
    this.manager = await PorcupineManager.fromKeywordPaths(
      PICOVOICE_ACCESS_KEY,
      [keywordPath],
      (keywordIndex) => {
        AlertStateMachine.startSOS("voice_phrase");
      }
    );

    await this.manager.start();
  }
}
```

#### Level 2: wake phrase + intent

```text
Wake phrase detected
  → start Rhino intent
  → if intent is "send_sos", trigger SOS
```

### Demo shortcut

Because custom wake-word file generation can take time:

* Use a built-in keyword for initial demo.
* UI says “Custom phrase armed.”
* Later swap in custom `.ppn`.

### Files

```text
apps/mobile/src/safety/triggers/VoicePhraseTrigger.ts
apps/mobile/src/safety/ui/TriggerSettingsScreen.tsx
```

### Acceptance criteria

* Saying the phrase triggers SOS.
* The hidden panel shows “Voice trigger armed.”
* Works offline after initialization/model setup.

---

## Feature 10 — Offline functionality with SMS + mesh

### Existing solution fit

Vani validates the offline-first emergency pattern: React Native app, offline emergency guidance, SOS SMS, GPS link, and “must work with or without internet” philosophy. ([GitHub][2]) For SMS, Expo SMS opens the system SMS UI rather than silently sending. ([Expo Documentation][32]) On Android, native `SmsManager` can send SMS programmatically with the proper telephony feature and permissions. ([Android Developers][33])

### Custom implementation

Offline hierarchy:

```text
SOS triggered
  → save alert locally
  → try backend
  → if backend fails:
       broadcast mesh envelope
       try Android direct SMS if available
       open SMS composer if direct SMS unavailable
       start local audio recording
  → keep retrying backend
```

Android direct SMS native module:

```kotlin
class DirectSmsModule : ReactContextBaseJavaModule {
  @ReactMethod
  fun sendSms(phoneNumber: String, message: String, promise: Promise) {
    try {
      val smsManager = SmsManager.getDefault()
      smsManager.sendTextMessage(phoneNumber, null, message, null, null)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("SMS_FAILED", e)
    }
  }
}
```

iOS path:

* Use `expo-sms` composer.
* Rely on mesh relay or backend channels for automatic send.

### Mesh path

See Phase 6.

### Acceptance criteria

* With internet off, SOS is saved.
* Mesh envelope broadcasts.
* Android device can send SMS directly in sideload/demo build.
* iOS opens prefilled SMS composer or waits for relay.

---

## Feature 11 — Multiple alert-sending channels

### Existing solution fit

This belongs in backend adapters. Twilio handles SMS and voice. Telegram Bot API is simple HTTP. WhatsApp works through Meta Cloud API or Twilio sandbox/templates. ([Twilio][14])

### Custom implementation

Create channel interface:

```ts
export interface AlertChannel {
  name: DeliveryChannel;
  send(alert: SafetyAlert, contact: SafeContact): Promise<DeliveryAttempt>;
}
```

Adapters:

```text
SocketChannel
PushChannel
TwilioSmsChannel
TelegramChannel
WhatsAppChannel
TwilioVoiceChannel
MockPoliceChannel
EmailChannel
```

Delivery strategy:

```ts
const channelsForWarning = ["socket", "push", "telegram", "sms"];
const channelsForSOS = [
  "socket",
  "push",
  "sms",
  "telegram",
  "whatsapp",
  "voice_call",
  "mock_police",
];
```

Acceptance criteria:

* Dashboard shows channel waterfall.
* At least 3 external channels actually fire during demo.
* Failed channels show failure instead of blocking whole SOS.

---

## Feature 12 — Turn on microphone to listen to surroundings

### Accepted revised design

Do **not** let contacts remotely activate mic. Instead:

```text
Victim triggers SOS
  → victim phone starts one-way audio stream
  → safe contact dashboard listens
  → safe contact cannot speak back by default
```

### Implementation

Use LiveKit for live stream, local recording fallback.

```ts
await AlertStateMachine.startSOS(reason);
await AudioStreamService.startForAlert(alert.id);
```

Mobile UI:

* Show tiny “walk recording active” or hidden debug indicator in demo panel.
* Haptic confirmation after stream starts.
* If offline: “Recording locally, 3 chunks queued.”

Web UI:

```text
Live Audio
[ Connecting... ]
[ Listening live from Ana's phone ]
[ Audio stream ended ]
```

Acceptance criteria:

* Safe contact hears live microphone after SOS.
* Stream starts automatically after SOS.
* Resolve SOS stops stream.

---

## Feature 13 — Bot calling police / dispatcher

### Hackathon implementation

Do not call real emergency services during demo. Implement **MockPoliceChannel** that calls your own test number with Twilio and speaks the alert. Twilio Programmable Voice supports outbound calls, and Twilio also has formal emergency-calling products for PSAP routing in certain regions, which is a later legal/infrastructure track. ([Twilio][34])

Server:

```ts
class MockPoliceChannel implements AlertChannel {
  async send(alert: SafetyAlert) {
    return twilio.calls.create({
      to: process.env.MOCK_POLICE_NUMBER!,
      from: process.env.TWILIO_FROM_NUMBER!,
      twiml: `
        <Response>
          <Say voice="alice">
            Emergency safety alert. User ${alert.userId} triggered SOS.
            Last known location is latitude ${lat}, longitude ${lon}.
            Open the dashboard for live audio.
          </Say>
        </Response>
      `,
    });
  }
}
```

Demo framing:

```text
“Here we simulate a dispatcher/police integration using a mock emergency number.
In production this would require jurisdiction-specific emergency service integration.”
```

Acceptance criteria:

* SOS triggers automated call to your test phone.
* Voice reads user + location.
* Dashboard records `mock_police` delivery status.

---

## Feature 14 — Silent call reverse flow

### Revised accepted design

Implement:

```text
SOS triggered by victim
  → victim phone publishes one-way audio
  → safe contact dashboard subscribes
```

Do not implement remote silent auto-answer. This preserves the feature impact without building remote spyware behavior.

### Files

Same as Feature 12:

```text
apps/mobile/src/safety/audio/AudioStreamService.ts
apps/web/src/features/safety/components/AudioListener.tsx
apps/server/src/modules/safety/controllers/livekit.controller.ts
```

Acceptance criteria:

* Safe contact can hear surroundings after SOS.
* Safe contact cannot speak unless later two-way mode is enabled.

---

# 12. Web dashboard requirements

Add a `SafetyDashboard` page:

```text
Left:
  - user card
  - status: normal / warning / SOS active
  - last known location timestamp
  - battery/network/mesh status

Center:
  - map
  - normal route corridor
  - current point
  - anomaly point if any

Right:
  - buttons:
      Request Fresh Location
      Acknowledge Alert
      Call User
      Call Emergency Contact
      Start Mock Police Call
  - delivery matrix
  - alert timeline
  - live audio listener
```

Delivery matrix:

| Channel     | Status              |
| ----------- | ------------------- |
| Socket      | delivered           |
| Push        | sent                |
| SMS         | sent                |
| Telegram    | delivered           |
| WhatsApp    | queued              |
| Voice call  | answered            |
| Mesh        | relayed by Device B |
| Mock police | called              |

Acceptance criteria:

* Judges can see all channels visually.
* Mesh-delivered alerts have a badge.
* Audio starts from the dashboard without page reload.

---

# 13. Demo mode: must-have shortcuts

Add this config:

```ts
export const HACKATHON_DEMO = {
  enableDemoPanel: true,
  locationIntervalMs: 15_000,
  sosCountdownSec: 3,
  anomalyConsecutiveSamples: 1,
  meshHopLimit: 4,
  enableMockPolice: true,
  enableMockMeshFallback: true,
  enableVerboseTriggerOverlay: true,
};
```

Demo controls should let you force every risky feature:

```ts
type DemoAction =
  | "seed_route"
  | "simulate_normal_location"
  | "simulate_anomaly_location"
  | "trigger_warning"
  | "trigger_sos"
  | "simulate_mesh_relay"
  | "start_audio"
  | "stop_audio"
  | "call_mock_police"
  | "flush_outbox";
```

This makes the project demoable even if sensors/background/network are unreliable on stage.

---

# 14. Exact AI-agent execution order

Give this to the coding agent almost verbatim.

## Agent task 1 — Fork bootstrap

1. Clone Locatr.
2. Install dependencies.
3. Run mobile, server, and web.
4. Confirm existing map/dashboard works.
5. Add `.env.example.safety`.

Done when:

* `yarn dev` works.
* Web dashboard loads.
* Mobile app starts.

---

## Agent task 2 — Add safety types and DB

1. Create mobile `src/safety/types.ts`.
2. Create mobile SQLite migration.
3. Create outbox helpers.
4. Create server Mongoose models.
5. Add `/api/v1/safety/health`.

Done when:

* Mobile creates DB.
* Server exposes safety health check.
* TypeScript compiles.

---

## Agent task 3 — Sparse location

1. Implement `LocationBeaconService`.
2. Add “Sparse Mode” status card.
3. Add server `POST /safety/location`.
4. Add web last-known marker.
5. Add outbox retry.

Done when:

* Mobile sends location.
* Web receives location.
* Offline queue flushes.

---

## Agent task 4 — Safe contacts and location request

1. Add SafeContact model.
2. Add request location endpoint.
3. Add socket event `location:request`.
4. Mobile handles request.
5. Web button requests fresh location.

Done when:

* Dashboard can request phone location.
* Phone responds with fresh point.

---

## Agent task 5 — Alert state machine

1. Implement `AlertStateMachine`.
2. Add warning endpoint.
3. Add SOS endpoint.
4. Add web alert timeline.
5. Add hidden panel test buttons.

Done when:

* Warning appears on dashboard.
* SOS appears on dashboard.
* Cancel/resolve works.

---

## Agent task 6 — Delivery gateway

1. Implement `AlertChannel` interface.
2. Implement SocketChannel.
3. Implement TwilioSmsChannel.
4. Implement TelegramChannel.
5. Implement TwilioVoiceChannel.
6. Implement MockPoliceChannel.
7. Add DeliveryMatrix web component.

Done when:

* SOS sends at least SMS + Telegram + voice call.
* Dashboard shows statuses.

---

## Agent task 7 — Audio streaming

1. Add LiveKit env vars.
2. Add backend token endpoints.
3. Add mobile `AudioStreamService`.
4. Add web `AudioListener`.
5. Start audio automatically after SOS.

Done when:

* SOS starts live audio.
* Dashboard hears phone mic.
* Resolve stops audio.

---

## Agent task 8 — Anomaly detection

1. Add DemoRouteSeeder.
2. Add RouteProfile model.
3. Add H3/Turf scoring.
4. Add `/anomaly/train`.
5. Add `/anomaly/evaluate`.
6. Trigger warning if anomaly score high.
7. Render route corridor on web.

Done when:

* Normal route does nothing.
* Deviation sends warning.
* Dashboard explains warning reason.

---

## Agent task 9 — Triggers

Implement in this order:

1. Hidden UI trigger.
2. Tap pattern trigger.
3. Voice phrase trigger.
4. Volume button trigger.
5. App Shortcut/deep link trigger.
6. Apple Watch trigger/simulator.

Done when:

* Each trigger calls same state machine.
* Dashboard shows correct `reason`.

---

## Agent task 10 — Mesh relay

1. Implement `MeshTransport` interface.
2. Implement `MockMeshTransport`.
3. Implement `MeshService` envelope/dedupe/forwarding.
4. Implement `/mesh/ingest`.
5. Add mesh badge on dashboard.
6. Try Bridgefy.
7. If Bridgefy fails, keep mock mesh and optionally Android Nearby.

Done when:

* Device A offline triggers SOS.
* Device B relays envelope.
* Dashboard shows mesh-delivered SOS.

---

# 15. Minimal code skeletons

## AlertStateMachine

```ts
export class AlertStateMachine {
  constructor(
    private readonly api: AlertApi,
    private readonly location: LocationBeaconService,
    private readonly audio: AudioStreamService,
    private readonly mesh: MeshService
  ) {}

  async sendWarning(reason: AlertReason, confidence?: number) {
    const point = await this.location.getFreshPoint("anomaly");

    const alert = await this.api.createWarning({
      reason,
      confidence,
      location: point,
    });

    await this.mesh.broadcastWarningIfOffline(alert, point);
    return alert;
  }

  async startSOS(reason: AlertReason, options?: { countdownSec?: number }) {
    const countdownSec = options?.countdownSec ?? 3;

    if (countdownSec > 0) {
      await this.showCountdown(countdownSec);
    }

    return this.confirmSOS(reason);
  }

  async confirmSOS(reason: AlertReason) {
    const point = await this.location.getFreshPoint("sos");

    const alert = await this.api.createSOS({
      reason,
      location: point,
    });

    await Promise.allSettled([
      this.audio.startForAlert(alert.id),
      this.mesh.broadcastSOS(alert, point),
    ]);

    return alert;
  }

  private async showCountdown(seconds: number) {
    // Display SOSCountdown UI through global store/event emitter.
    // Allow cancellation with real PIN.
  }
}
```

## DeliveryGateway

```ts
export class DeliveryGateway {
  constructor(private readonly channels: AlertChannel[]) {}

  async fanOut(alert: SafetyAlert, contacts: SafeContact[]) {
    const attempts: DeliveryAttempt[] = [];

    for (const contact of contacts) {
      for (const channel of this.channelsFor(alert, contact)) {
        try {
          const attempt = await channel.send(alert, contact);
          attempts.push(attempt);
        } catch (err) {
          attempts.push({
            id: nanoid(),
            alertId: alert.id,
            contactId: contact.id,
            channel: channel.name,
            status: "failed",
            error: err instanceof Error ? err.message : String(err),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      }
    }

    return attempts;
  }

  private channelsFor(alert: SafetyAlert, contact: SafeContact) {
    if (alert.type === "warning") {
      return this.channels.filter((c) =>
        ["socket", "push", "telegram", "sms"].includes(c.name)
      );
    }

    return this.channels;
  }
}
```

## MeshService

```ts
export class MeshService {
  constructor(
    private readonly transport: MeshTransport,
    private readonly store: MeshStore,
    private readonly api: AlertApi
  ) {}

  async start() {
    await this.transport.start(
      { nodeName: await this.getNodeName() },
      (env) => this.handleEnvelope(env)
    );
  }

  async broadcastSOS(alert: SafetyAlert, point: LocationPoint) {
    const env = await this.createEnvelope("sos", alert, point);
    await this.store.markSeen(env.id);
    await this.transport.broadcast(env);
  }

  async broadcastWarningIfOffline(alert: SafetyAlert, point: LocationPoint) {
    if (await NetworkService.hasInternet()) return;
    const env = await this.createEnvelope("warning", alert, point);
    await this.store.markSeen(env.id);
    await this.transport.broadcast(env);
  }

  private async handleEnvelope(env: MeshEnvelope) {
    if (await this.store.hasSeen(env.id)) return;
    await this.store.markSeen(env.id);

    if (new Date(env.expiresAt).getTime() < Date.now()) return;

    if (await NetworkService.hasInternet()) {
      await this.api.ingestMeshEnvelope(env);
    }

    if (env.hopCount < env.hopLimit) {
      await sleep(500 + Math.random() * 1500);
      await this.transport.broadcast({
        ...env,
        hopCount: env.hopCount + 1,
      });
    }
  }
}
```

---

# 16. What to cut if time is short

Build in this order for maximum demo impact:

| Priority | Feature                            | Reason                                |
| -------- | ---------------------------------- | ------------------------------------- |
| P0       | SOS state machine + dashboard      | Everything depends on this.           |
| P0       | Sparse location + request location | Core track requirement.               |
| P0       | Twilio SMS/voice + Telegram        | Very visible.                         |
| P0       | Audio stream after SOS             | Big “wow” feature.                    |
| P1       | Mesh relay                         | Biggest differentiator.               |
| P1       | Anomaly warning                    | Strong ML story.                      |
| P1       | Hidden Walk Companion UI           | Strong product story.                 |
| P2       | Tap pattern                        | Good demo trigger.                    |
| P2       | Voice phrase                       | Impressive if stable.                 |
| P2       | Volume trigger                     | Nice but flaky.                       |
| P3       | Apple Watch                        | Great if you have time/device.        |
| P3       | Action Button native intent        | Great if you have supported hardware. |
| P3       | WhatsApp                           | Setup friction; use sandbox only.     |
| P3       | Mock police call                   | Easy once Twilio voice works.         |

---

# 17. Final hackathon positioning

Pitch it as:

> “A battery-conscious safety app disguised as a normal walking companion. It learns usual routes, sends warning-only anomaly alerts, supports multiple discreet SOS triggers, shares sparse location instead of continuous tracking, works through SMS and nearby-device mesh when internet is unavailable, and automatically starts one-way audio streaming only after the user triggers distress.”

That story fits the track perfectly and makes the project look much bigger than a basic “send my location” app.

[1]: https://github.com/kadirmetin/locatr "GitHub - kadirmetin/locatr: Real-time family location tracking app with privacy-first approach. Built with React Native, React, and Node.js. · GitHub"
[2]: https://github.com/dakiyaanoosi/Vani "GitHub - dakiyaanoosi/Vani: Offline-first emergency assistance app with AI guidance, SOS via SMS, GPS location sharing, and voice input built in React Native. · GitHub"
[3]: https://github.com/senthamizhselvan-sm/silent-sos "GitHub - senthamizhselvan-sm/silent-sos: Silent SOS – A React Native-based emergency alert app with real-time SMS location, flashlight, and siren features for critical situations like fire, harassment, or kidnapping. Built with Expo and Firebase. · GitHub"
[4]: https://github.com/bridgefy/bridgefy-react-native "GitHub - bridgefy/bridgefy-react-native: The Bridgefy Software Development Kit (SDK) is a state-of-the-art, plug-and-play package that will let people use your mobile app when they don’t have access to the Internet, by using Bluetooth mesh networks. · GitHub"
[5]: https://github.com/butchmarshall/react-native-google-nearby-connection "GitHub - butchmarshall/react-native-google-nearby-connection: React Native wrapper for the google nearby connection api · GitHub"
[6]: https://developer.apple.com/documentation/multipeerconnectivity?utm_source=chatgpt.com "Multipeer Connectivity | Apple Developer Documentation"
[7]: https://docs.expo.dev/versions/latest/sdk/task-manager/?utm_source=chatgpt.com "TaskManager - Expo Documentation"
[8]: https://github.com/livekit/client-sdk-react-native?utm_source=chatgpt.com "React Native client SDK for LiveKit - GitHub"
[9]: https://www.mongodb.com/docs/manual/core/indexes/index-types/geospatial/2dsphere/?utm_source=chatgpt.com "2dsphere Indexes - Database Manual - MongoDB Docs"
[10]: https://docs.expo.dev/versions/latest/sdk/sqlite/?utm_source=chatgpt.com "SQLite - Expo Documentation"
[11]: https://docs.expo.dev/versions/latest/sdk/securestore/?utm_source=chatgpt.com "SecureStore - Expo Documentation"
[12]: https://docs.expo.dev/versions/latest/sdk/location/?utm_source=chatgpt.com "Location - Expo Documentation"
[13]: https://docs.expo.dev/versions/latest/sdk/notifications/?utm_source=chatgpt.com "Notifications - Expo Documentation"
[14]: https://www.twilio.com/docs/messaging/quickstart?utm_source=chatgpt.com "SMS developer quickstart - Twilio"
[15]: https://core.telegram.org/bots/api?utm_source=chatgpt.com "Telegram Bot API"
[16]: https://www.twilio.com/docs/whatsapp/tutorial/send-whatsapp-notification-messages-templates?utm_source=chatgpt.com "Send WhatsApp notification messages with templates - Twilio"
[17]: https://docs.expo.dev/versions/latest/sdk/audio/?utm_source=chatgpt.com "Audio (expo-audio) - Expo Documentation"
[18]: https://developers.google.com/nearby/connections/overview?utm_source=chatgpt.com "Overview | Nearby Connections | Google for Developers"
[19]: https://developer.android.com/about/versions/oreo/background-location-limits?utm_source=chatgpt.com "Background Location Limits - Android Developers"
[20]: https://docs.mapbox.com/api/navigation/map-matching/?utm_source=chatgpt.com "Map Matching API - Mapbox"
[21]: https://github.com/uber/h3-js?utm_source=chatgpt.com "GitHub - uber/h3-js: h3-js provides a JavaScript version of H3, a ..."
[22]: https://turfjs.org/docs/api/nearestPointOnLine?utm_source=chatgpt.com "nearestPointOnLine - Turf.js"
[23]: https://github.com/watch-connectivity/react-native-watch-connectivity?utm_source=chatgpt.com "React Native Watch Connectivity - GitHub"
[24]: https://github.com/EvanBacon/expo-apple-targets "GitHub - EvanBacon/expo-apple-targets: Config Plugin to setup Apple targets · GitHub"
[25]: https://docs.expo.dev/versions/latest/sdk/accelerometer/?utm_source=chatgpt.com "Accelerometer - Expo Documentation"
[26]: https://github.com/Doko-Demo-Doa/react-native-shake?utm_source=chatgpt.com "Doko-Demo-Doa/react-native-shake - GitHub"
[27]: https://developer.apple.com/documentation/appintents/?utm_source=chatgpt.com "App Intents | Apple Developer Documentation"
[28]: https://github.com/hirbod/react-native-volume-manager?utm_source=chatgpt.com "react-native-volume-manager - GitHub"
[29]: https://developer.apple.com/documentation/avfaudio/avaudiosession/outputvolume?utm_source=chatgpt.com "outputVolume | Apple Developer Documentation"
[30]: https://picovoice.ai/docs/api/porcupine-react-native/?utm_source=chatgpt.com "Porcupine Wake Word | React Native API - Picovoice Docs"
[31]: https://picovoice.ai/docs/quick-start/rhino-react-native/?utm_source=chatgpt.com "Rhino Speech-to-Intent | React Native - Picovoice Docs"
[32]: https://docs.expo.dev/versions/latest/sdk/sms/?utm_source=chatgpt.com "SMS - Expo Documentation"
[33]: https://developer.android.com/reference/android/telephony/SmsManager?utm_source=chatgpt.com "SmsManager | API reference | Android Developers"
[34]: https://www.twilio.com/docs/voice/tutorials/how-to-make-outbound-phone-calls?utm_source=chatgpt.com "Make outbound phone calls - Twilio"
