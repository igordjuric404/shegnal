# SheSafe Hackathon App Overview

You’re right: for the hackathon, the objective is not “ship a policy-perfect consumer app.” The objective is to demonstrate the largest, most technically impressive safety surface area with a believable architecture. Avoid building anything that turns into covert surveillance, but the direction is clear: prototype fast, show mesh/offline, show multiple triggers, show anomaly ML, show audio streaming after distress, and leave compliance hardening for later.

This file is the overview and implementation backbone. Feature-specific details live in `docs/features/`.

## 1. Hackathon Target: What The Judges Should See

Build the demo around this story:

1. The app opens as a Walk Companion app: map, compass/weather/steps, route history.
2. User starts a walk. The app sends sparse location pings, not continuous tracking.
3. The safe contact opens the web dashboard and sees the user’s last known location.
4. Safe contact clicks Request Fresh Location. The phone updates once.
5. User deviates from a learned route. The system sends a warning, not SOS.
6. User triggers SOS via:
   - hidden UI gesture,
   - tap pattern,
   - voice phrase,
   - volume-button pattern,
   - Action Button/App Shortcut,
   - Apple Watch button if time allows.
7. SOS fans out through:
   - in-app socket/push,
   - SMS/Twilio,
   - Telegram bot,
   - WhatsApp sandbox/template,
   - voice call to safe contact.
8. User turns off internet. SOS still propagates through nearby app devices via mesh relay.
9. After SOS, the victim phone starts one-way audio streaming to the safe-contact dashboard.
10. If no network is available, audio is recorded locally and uploaded later.

That is the winning hackathon demo.

## 2. Use Locatr As The Base, Not A Greenfield App

### Main Base

Use Locatr:

- `apps/mobile`: React Native + Expo + TypeScript + Mapbox.
- `apps/web`: Next.js dashboard.
- `apps/server`: Node.js + Express + TypeScript + MongoDB.
- Infrastructure already includes Socket.io and Docker.

This is a much better base than a tiny SOS-only app because the idea needs mobile + backend + safe-contact dashboard + real-time events + maps.

### Reference Repos To Borrow Ideas From

Use these as reference, not as the main fork:

| Repo / library                        | Why it matters |
| ------------------------------------- | -------------- |
| Vani                                  | React Native offline-first emergency app with SOS via SMS, GPS link, countdown confirmation, and offline behavior. Useful for SOS/offline UX. |
| Silent SOS                            | React Native/Expo + Firebase emergency alert app with SMS/location/siren-like features. Useful for quick safety UI patterns. |
| Bridgefy React Native SDK             | Cross-platform offline Bluetooth mesh SDK for iOS/Android. This is the most impressive offline mesh route if integration works quickly. |
| Google Nearby Connections wrapper     | Android-oriented React Native wrapper for Nearby Connections; useful as a fallback/experimental Android mesh transport. The wrapper exposes byte, file, and stream payload-style APIs, but it is old and will likely need modernization. |
| Apple Multipeer Connectivity          | Native iOS framework for nearby discovery and communication with messages, streams, and resources. Best iOS-native fallback for mesh if Bridgefy is not usable. |

## 3. Hackathon Architecture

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

Use Expo development builds, not Expo Go. Expo TaskManager has explicit limitations in Expo Go: it is unavailable on Android and does not support background execution on iOS inside Expo Go.

## 4. Install Plan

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

LiveKit’s React Native SDK is intended for realtime audio/video/data features in React Native, and the LiveKit Node server SDK is used to create/manage rooms and generate access tokens from the backend.

## 5. Repository Structure To Add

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

## 6. Shared Types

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
  | "mesh";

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

## 7. Backend API Contract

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

## 8. Data Models

Use MongoDB GeoJSON points and add a `2dsphere` index for location queries. MongoDB supports `2dsphere` geospatial indexes for queries on spherical surfaces using GeoJSON-style data.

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

## 9. Local Offline Database

Use `expo-sqlite` for persistent offline queues. Expo SQLite supports app-local databases and can be configured with SQLCipher through its config plugin if you want encryption later. Use `expo-secure-store` for secrets/tokens/mesh keys because it provides encrypted local key-value storage.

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

## 10. Implementation Phases For The Coding Agent

### Phase 0: Make The Demo Controllable

Add a hidden Demo Control Panel:

```text
Hidden path:
Walk Companion screen -> tap app title 7 times -> enter 0000 -> Demo Control Panel
```

Demo controls:

- Set location beacon interval: `15 sec / 60 sec / 5 min`.
- Toggle internet simulation: `online / poor / offline / mesh only`.
- Trigger warning.
- Trigger SOS.
- Trigger fake anomaly.
- Start/stop audio stream.
- Send mesh relay test.
- Reset demo database.
- Seed demo route.

This is essential. Hackathon demos fail when you depend on real background timing.

### Phase 1: Core Sparse Location

Use `expo-location` initially. Expo Location is the correct starting API for location permissions, current position, tracking, and geofencing in Expo/React Native.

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

- Use `15 seconds` in demo mode.
- Label production setting as “5 minutes.”
- Show “Battery Saver Sparse Mode” in UI.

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

- Mobile app shows last sent timestamp.
- Web dashboard updates marker.
- If network is disabled, points accumulate locally.
- When network returns, queued points upload.

### Phase 2: Safe Contacts And Location Request

Use Locatr’s existing real-time foundation with Socket.io. Also add Expo Notifications for push tokens; Expo Notifications supports push tokens and foreground/background notification listeners.

Backend flow:

```text
Safe contact clicks Request Location
  -> POST /safety/location/request
  -> server writes LocationRequest record
  -> server emits socket event to mobile if connected
  -> server also sends push notification/data payload
  -> mobile receives request
  -> mobile gets fresh location
  -> mobile posts location
  -> server updates dashboard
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

Acceptance criteria:

- Web dashboard button instantly shows either “Fresh location received” or “Showing last known location.”
- Mobile logs the request in hidden panel.
- Demo can run with both apps foregrounded via socket even if push setup is incomplete.

### Phase 3: SOS/Warning State Machine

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

- Warning: sends location + explanation, no siren/audio.
- SOS: sends location + starts delivery waterfall + starts audio stream.
- Countdown: 5 seconds by default; can be disabled in demo panel.
- Duress PIN: entering fake cancel PIN cancels UI but keeps alert active.

Acceptance criteria:

- All triggers call `AlertStateMachine.startSOS(...)`.
- Anomaly calls `sendWarning(...)`.
- Web dashboard shows alert timeline.

### Phase 4: Multi-Channel Alert Delivery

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
  }
}
```

Recommended hackathon channel order:

1. Socket.io dashboard.
2. Push notification.
3. Twilio SMS.
4. Telegram bot.
5. WhatsApp sandbox/template.
6. Twilio voice call to safe contact.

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
```

Acceptance criteria:

- Delivery matrix in web dashboard shows per-channel status.
- At least SMS + Telegram + voice call work live.
- WhatsApp can be marked “sandbox sent” if configured.

### Phase 5: Victim-Started One-Way Audio Stream

Use LiveKit for the impressive version. The mobile app publishes microphone audio after SOS; the safe-contact dashboard subscribes.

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

Offline fallback:

```text
SOS active
  -> Try LiveKit
  -> If no internet, record encrypted 15-second chunks
  -> Store chunk metadata in SQLite
  -> Upload chunks when online
```

Acceptance criteria:

- During SOS, dashboard plays phone microphone audio.
- If LiveKit fails, app records local audio and shows “queued evidence chunks.”
- Stopping/resolving alert stops stream.

### Phase 6: Mesh Relay Offline Network

This is one of the most impressive hackathon differentiators.

Recommended implementation ladder:

#### Option A: Bridgefy First

Bridgefy’s React Native SDK is designed to add offline communication via Bluetooth mesh networks on Android and iOS. Use this if setup/API key is available fast.

#### Option B: Android Nearby Connections Fallback

Google Nearby Connections is a peer-to-peer API for discovery, connection, and data exchange with nearby devices regardless of network connectivity. The React Native wrapper exists but is old and Android-heavy; use only if the agent can patch it quickly.

#### Option C: iOS Native Multipeer Fallback

Apple Multipeer Connectivity supports discovery and communication with nearby devices using messages, streams, and resources. Implement a thin Swift native module if Bridgefy fails.

#### Option D: Mock Mesh Fallback For Demo

If real mesh breaks, implement `MockMeshTransport` using local Socket.io rooms or LAN discovery and label it “mesh simulation.” Keep the same `MeshTransport` interface so real mesh can be swapped in.

Mesh protocol:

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

- Victim device with internet disabled can trigger SOS.
- Relay device receives envelope.
- Backend receives `/mesh/ingest`.
- Dashboard shows mesh badge.
- Twilio/Telegram sends from server after relay.

## 11. Web Dashboard Requirements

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
  - delivery matrix
  - alert timeline
  - live audio listener
```

Delivery matrix:

| Channel    | Status              |
| ---------- | ------------------- |
| Socket     | delivered           |
| Push       | sent                |
| SMS        | sent                |
| Telegram   | delivered           |
| WhatsApp   | queued              |
| Voice call | answered            |
| Mesh       | relayed by Device B |

Acceptance criteria:

- Judges can see all channels visually.
- Mesh-delivered alerts have a badge.
- Audio starts from the dashboard without page reload.

## 12. Demo Mode: Must-Have Shortcuts

Add this config:

```ts
export const HACKATHON_DEMO = {
  enableDemoPanel: true,
  locationIntervalMs: 15_000,
  sosCountdownSec: 3,
  anomalyConsecutiveSamples: 1,
  meshHopLimit: 4,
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
  | "flush_outbox";
```

This makes the project demoable even if sensors/background/network are unreliable on stage.

## 13. Exact AI-Agent Execution Order

Give this to the coding agent almost verbatim.

### Agent Task 1: Fork Bootstrap

1. Clone Locatr.
2. Install dependencies.
3. Run mobile, server, and web.
4. Confirm existing map/dashboard works.
5. Add `.env.example.safety`.

Done when:

- `yarn dev` works.
- Web dashboard loads.
- Mobile app starts.

### Agent Task 2: Add Safety Types And DB

1. Create mobile `src/safety/types.ts`.
2. Create mobile SQLite migration.
3. Create outbox helpers.
4. Create server Mongoose models.
5. Add `/api/v1/safety/health`.

Done when:

- Mobile creates DB.
- Server exposes safety health check.
- TypeScript compiles.

### Agent Task 3: Sparse Location

1. Implement `LocationBeaconService`.
2. Add “Sparse Mode” status card.
3. Add server `POST /safety/location`.
4. Add web last-known marker.
5. Add outbox retry.

Done when:

- Mobile sends location.
- Web receives location.
- Offline queue flushes.

### Agent Task 4: Safe Contacts And Location Request

1. Add SafeContact model.
2. Add request location endpoint.
3. Add socket event `location:request`.
4. Mobile handles request.
5. Web button requests fresh location.

Done when:

- Dashboard can request phone location.
- Phone responds with fresh point.

### Agent Task 5: Alert State Machine

1. Implement `AlertStateMachine`.
2. Add warning endpoint.
3. Add SOS endpoint.
4. Add web alert timeline.
5. Add hidden panel test buttons.

Done when:

- Warning appears on dashboard.
- SOS appears on dashboard.
- Cancel/resolve works.

### Agent Task 6: Delivery Gateway

1. Implement `AlertChannel` interface.
2. Implement SocketChannel.
3. Implement TwilioSmsChannel.
4. Implement TelegramChannel.
5. Implement TwilioVoiceChannel.
6. Add DeliveryMatrix web component.

Done when:

- SOS sends at least SMS + Telegram + voice call.
- Dashboard shows statuses.

### Agent Task 7: Audio Streaming

1. Add LiveKit env vars.
2. Add backend token endpoints.
3. Add mobile `AudioStreamService`.
4. Add web `AudioListener`.
5. Start audio automatically after SOS.

Done when:

- SOS starts live audio.
- Dashboard hears phone mic.
- Resolve stops audio.

### Agent Task 8: Anomaly Detection

1. Add DemoRouteSeeder.
2. Add RouteProfile model.
3. Add H3/Turf scoring.
4. Add `/anomaly/train`.
5. Add `/anomaly/evaluate`.
6. Trigger warning if anomaly score high.
7. Render route corridor on web.

Done when:

- Normal route does nothing.
- Deviation sends warning.
- Dashboard explains warning reason.

### Agent Task 9: Triggers

Implement in this order:

1. Hidden UI trigger.
2. Tap pattern trigger.
3. Voice phrase trigger.
4. Volume button trigger.
5. App Shortcut/deep link trigger.
6. Apple Watch trigger/simulator.

Done when:

- Each trigger calls same state machine.
- Dashboard shows correct `reason`.

### Agent Task 10: Mesh Relay

1. Implement `MeshTransport` interface.
2. Implement `MockMeshTransport`.
3. Implement `MeshService` envelope/dedupe/forwarding.
4. Implement `/mesh/ingest`.
5. Add mesh badge on dashboard.
6. Try Bridgefy.
7. If Bridgefy fails, keep mock mesh and optionally Android Nearby.

Done when:

- Device A offline triggers SOS.
- Device B relays envelope.
- Dashboard shows mesh-delivered SOS.

## 14. Minimal Code Skeletons

### AlertStateMachine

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

### DeliveryGateway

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

### MeshService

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

## 15. What To Cut If Time Is Short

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

## 16. Final Hackathon Positioning

Pitch it as:

> “A battery-conscious safety app disguised as a normal walking companion. It learns usual routes, sends warning-only anomaly alerts, supports multiple discreet SOS triggers, shares sparse location instead of continuous tracking, works through SMS and nearby-device mesh when internet is unavailable, and automatically starts one-way audio streaming only after the user triggers distress.”
