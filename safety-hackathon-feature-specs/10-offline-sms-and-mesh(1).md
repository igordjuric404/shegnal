# Feature 10: Offline Functionality With SMS + Mesh

# Executive Summary

This file expands the offline functionality plan into an implementation-ready blueprint.

The original intent is preserved: when internet connectivity is weak or absent, an SOS should still be saved locally, attempted through SMS where possible, and propagated through nearby devices running the app using a mesh/nearby transport. The existing plan correctly defines the hierarchy: save alert locally, try backend, if backend fails broadcast mesh envelope, try Android direct SMS or iOS SMS composer, start local audio recording, and keep retrying. This expanded specification turns that into concrete local storage, offline state machine, Android native SMS module, iOS SMS composer fallback, mesh protocol, transport abstraction, relay ingestion endpoint, deduplication, signing assumptions, dashboard behavior, tests, and acceptance criteria.

Primary implementation goal:

```text
Victim device has no internet
  -> user triggers SOS
  -> app saves SOS and location locally
  -> app broadcasts signed mesh envelope
  -> nearby relay device receives envelope
  -> relay device posts envelope to backend
  -> backend creates SOS with sourceTransport = mesh
  -> normal alert delivery fanout starts
```

Hackathon priority: implement `MockMeshTransport` and one real-ish transport if possible. The mesh protocol and server ingest must work even if the transport is simulated.

# Global Dependencies

## Required feature dependencies

- Feature 1 sparse location local DB/outbox.
- Feature 11 alert delivery gateway.
- Feature 12 audio recording fallback if live audio is unavailable.
- Shared `AlertStateMachine`.
- Web dashboard delivery matrix with mesh badge.

## Mobile packages

Core:

```bash
yarn add expo-sms expo-sqlite expo-secure-store @react-native-community/netinfo react-native-uuid tweetnacl tweetnacl-util
```

Optional mesh transports:

```bash
yarn add bridgefy-react-native
yarn add react-native-ble-manager
```

Android Nearby Connections fallback may require native modernization:

```bash
yarn add react-native-google-nearby-connection
```

## Native/platform APIs

- Android direct SMS:
  - `android.telephony.SmsManager`
  - Documentation: https://developer.android.com/reference/android/telephony/SmsManager
- Expo SMS composer:
  - https://docs.expo.dev/versions/latest/sdk/sms/
- Bridgefy React Native SDK:
  - https://github.com/bridgefy/bridgefy-react-native
- Google Nearby Connections:
  - https://developers.google.com/nearby/connections/overview
- Apple Multipeer Connectivity:
  - https://developer.apple.com/documentation/multipeerconnectivity
- React Native BLE Manager:
  - https://innoveit.github.io/react-native-ble-manager/

## Required environment variables

Server:

```env
SAFETY_MESH_ENABLED=true
SAFETY_MESH_DEMO_MODE=true
SAFETY_MESH_ENFORCE_SIGNATURE=false
SAFETY_MESH_ENVELOPE_TTL_SECONDS=600
SAFETY_ANDROID_DIRECT_SMS_ENABLED=true
```

Mobile:

```env
EXPO_PUBLIC_SAFETY_MESH_TRANSPORT=mock
EXPO_PUBLIC_SAFETY_MESH_DEMO_MODE=true
```

## Required mobile permissions

Android:

```json
{
  "android": {
    "permissions": [
      "SEND_SMS",
      "BLUETOOTH",
      "BLUETOOTH_SCAN",
      "BLUETOOTH_CONNECT",
      "ACCESS_FINE_LOCATION",
      "ACCESS_COARSE_LOCATION",
      "NEARBY_WIFI_DEVICES"
    ]
  }
}
```

iOS:

```json
{
  "ios": {
    "infoPlist": {
      "NSBluetoothAlwaysUsageDescription": "Used to relay emergency messages to nearby app users when internet is unavailable.",
      "NSLocalNetworkUsageDescription": "Used for nearby emergency relay demo when internet is unavailable."
    }
  }
}
```

Actual required permissions vary by chosen mesh transport. Keep `MockMeshTransport` as the reliable demo baseline.

## Assumptions

1. Completely offline delivery is impossible without another transport; mesh and SMS are that transport.
2. Android direct SMS is for sideload/demo builds and may not be store-compatible later.
3. iOS cannot silently send SMS; it opens the system SMS composer.
4. Mesh envelope payload should be minimal and time-limited.
5. For hackathon, signature enforcement can be disabled but message ID deduplication must still exist.

### Expanded Implementation Plan

## 1. Define offline state and event types

Create:

```text
apps/mobile/src/safety/offline/offline.types.ts
apps/mobile/src/safety/mesh/MeshEnvelope.ts
apps/server/src/modules/safety/mesh.types.ts
```

Types:

```ts
export type OfflineMode =
  | "online"
  | "poor"
  | "offline"
  | "mesh_only"
  | "simulated_offline";

export type OfflineSosStatus =
  | "saved_locally"
  | "backend_sent"
  | "backend_failed"
  | "mesh_broadcast"
  | "sms_attempted"
  | "sms_sent"
  | "sms_composer_opened"
  | "audio_recording_local"
  | "relay_ingested";

export type MeshEnvelopeKind =
  | "sos"
  | "warning"
  | "location_point"
  | "ack"
  | "relay_ping";

export type MeshEnvelope = {
  protocolVersion: "safewalk.mesh.v1";
  id: string;
  originUserId: string;
  alertId?: string;
  kind: MeshEnvelopeKind;
  priority: 1 | 2 | 3 | 4 | 5;
  createdAt: string;
  expiresAt: string;
  hopLimit: number;
  hopCount: number;
  payload: {
    userDisplayName?: string;
    lat?: number;
    lon?: number;
    accuracyMeters?: number;
    reason?: string;
    message?: string;
    batteryPct?: number;
    lastKnownLocationCreatedAt?: string;
  };
  signature?: string;
  relayPath?: string[];
};
```

Rules:

1. `kind = "sos"` has priority `5`.
2. Envelope expires after 10 minutes by default.
3. Hop limit defaults to 4.
4. Relay devices must dedupe by envelope ID.
5. Relay devices must not rebroadcast expired envelopes.
6. Relay devices should append their anonymous relay ID to `relayPath` if demo needs visualization.

## 2. Add local offline tables

Update mobile migrations:

```sql
CREATE TABLE IF NOT EXISTS local_alerts (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  backend_alert_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mesh_seen (
  envelope_id TEXT PRIMARY KEY,
  first_seen_at TEXT NOT NULL,
  forwarded INTEGER NOT NULL DEFAULT 0,
  ingested INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mesh_outbox (
  envelope_id TEXT PRIMARY KEY,
  envelope_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  broadcast_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS offline_delivery_attempts (
  id TEXT PRIMARY KEY,
  alert_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  status TEXT NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

Create:

```text
apps/mobile/src/safety/offline/OfflineStore.ts
apps/mobile/src/safety/mesh/meshStore.ts
```

Methods:

```ts
saveLocalAlert(...)
getLocalAlert(...)
markLocalAlertBackendSent(...)
saveMeshEnvelope(...)
hasSeenMeshEnvelope(...)
markMeshEnvelopeSeen(...)
markMeshEnvelopeBroadcast(...)
markMeshEnvelopeIngested(...)
recordOfflineDeliveryAttempt(...)
```

## 3. Implement network state service

Create:

```text
apps/mobile/src/safety/offline/NetworkStateService.ts
```

Use `@react-native-community/netinfo`.

Interface:

```ts
export class NetworkStateService {
  async getMode(): Promise<OfflineMode>;
  subscribe(listener: (mode: OfflineMode) => void): () => void;
  setSimulatedMode(mode: OfflineMode | null): void;
  async hasInternet(): Promise<boolean>;
}
```

Rules:

1. If demo simulated mode is set, return it.
2. If NetInfo says internet reachable, return `online`.
3. If connected but not internet reachable, return `poor`.
4. If not connected, return `offline`.
5. `mesh_only` can be set explicitly by demo panel.

## 4. Implement offline SOS coordinator

Create:

```text
apps/mobile/src/safety/offline/OfflineSosCoordinator.ts
```

Interface:

```ts
export class OfflineSosCoordinator {
  async handleSosTriggered(input: {
    alertId: string;
    reason: AlertReason;
    location?: LocationPoint | null;
  }): Promise<void>;

  async retryPendingOfflineWork(): Promise<void>;
}
```

Execution flow:

```text
SOS triggered
  -> save local alert
  -> attempt backend SOS creation
  -> if backend succeeds:
       mark backend sent
       continue normal delivery
  -> if backend fails:
       create mesh SOS envelope
       broadcast mesh envelope
       attempt SMS fallback
       start local audio recording fallback
       queue retry
```

Detailed steps:

1. Save local alert before any network call.
2. Try backend through `AlertApi.createSOS`.
3. If backend succeeds:
   - mark local alert `backend_sent`.
   - still optionally broadcast mesh relay test only if demo toggle enabled.
4. If backend fails because offline/timeout:
   - mark `backend_failed`.
   - call `MeshService.broadcastSOS(...)`.
   - call `SmsFallbackService.sendOfflineSos(...)`.
   - call `AudioRecorderFallback.startForAlert(...)`.
   - store outbox retry.
5. If backend returns validation/auth error:
   - record error.
   - do not repeatedly retry until auth/config fixed.
6. If user later regains internet:
   - retry backend alert creation or mesh ingest depending on local state.
7. Ensure repeated SOS triggers do not create unbounded duplicate alerts:
   - if SOS is already active, append status but do not create new local alert unless reason differs and demo mode allows.

## 5. Implement SMS fallback service

Create:

```text
apps/mobile/src/safety/offline/SmsFallbackService.ts
```

Interface:

```ts
export class SmsFallbackService {
  async sendOfflineSos(input: {
    safeContactPhones: string[];
    userDisplayName: string;
    alertId: string;
    location?: LocationPoint | null;
    reason: AlertReason;
  }): Promise<SmsFallbackResult>;
}
```

Message format:

```text
SOS from Ana
Reason: tap pattern
Last location: https://maps.google.com/?q=44.8125,20.4612
Accuracy: 18m
Time: 2026-06-19 18:03
Alert ID: abc123
```

Rules:

1. Keep SMS under 480 characters if possible.
2. If location is missing, send "Location unavailable".
3. If Android direct SMS is enabled and permission exists, use direct native module.
4. If direct SMS fails, fall back to Expo SMS composer.
5. On iOS, always use Expo SMS composer.
6. Record delivery attempt status:
   - `direct_sms_sent`,
   - `composer_opened`,
   - `unavailable`,
   - `failed`.

### Android direct SMS module

Create native files:

```text
apps/mobile/android/app/src/main/java/.../DirectSmsModule.kt
apps/mobile/android/app/src/main/java/.../DirectSmsPackage.kt
```

Kotlin skeleton:

```kotlin
class DirectSmsModule(private val reactContext: ReactApplicationContext)
  : ReactContextBaseJavaModule(reactContext) {

  override fun getName() = "DirectSms"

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

Required Android checks:

1. Check `SEND_SMS` permission before calling.
2. If permission missing, request it or use composer fallback.
3. If no telephony/SMS available, use composer fallback.
4. Record failure reason.

### iOS/Expo SMS composer

Use:

```ts
import * as SMS from "expo-sms";

const available = await SMS.isAvailableAsync();
if (available) {
  await SMS.sendSMSAsync(safeContactPhones, message);
}
```

Expo SMS uses system UI, so user must confirm send.

## 6. Implement mesh transport abstraction

Create:

```text
apps/mobile/src/safety/mesh/transports/MeshTransport.ts
```

Interface:

```ts
export type MeshPeer = {
  id: string;
  displayName?: string;
  rssi?: number;
  transport: "bridgefy" | "nearby" | "multipeer" | "ble" | "mock";
};

export type MeshStartConfig = {
  nodeId: string;
  nodeName: string;
};

export interface MeshTransport {
  start(config: MeshStartConfig, onEnvelope: (env: MeshEnvelope) => void): Promise<void>;
  stop(): Promise<void>;
  broadcast(env: MeshEnvelope): Promise<void>;
  sendToPeer(peerId: string, env: MeshEnvelope): Promise<void>;
  getPeers(): Promise<MeshPeer[]>;
}
```

Implement transports in this order:

1. `MockMeshTransport.ts`
2. `BridgefyTransport.ts`
3. `NearbyConnectionsTransport.android.ts`
4. `MultipeerTransport.ios.ts`
5. `BleTransport.ts` only if needed.

## 7. Implement `MockMeshTransport`

Create:

```text
apps/mobile/src/safety/mesh/transports/MockMeshTransport.ts
```

Purpose:

- Reliable hackathon fallback that simulates mesh with Socket.io or local in-app event bus.

Modes:

1. Single-device simulation:
   - broadcast immediately calls `onEnvelope` on a simulated relay handler.
2. Two-device local network simulation:
   - use backend/socket room named `mock-mesh`.
   - even if "victim internet off" is simulated, device B with internet can relay.

Implementation:

```ts
export class MockMeshTransport implements MeshTransport {
  async start(config, onEnvelope) { ... }
  async broadcast(env) {
    // In demo simulation, emit to socket room or local event bus.
  }
}
```

Demo behavior:

1. Device A with `simulated_offline` broadcasts to mock mesh room.
2. Device B receives envelope.
3. Device B posts `/safety/mesh/ingest`.
4. Dashboard shows mesh relay.

## 8. Implement `MeshService`

Create:

```text
apps/mobile/src/safety/mesh/MeshService.ts
```

Interface:

```ts
export class MeshService {
  async start(): Promise<void>;
  async stop(): Promise<void>;
  async broadcastSOS(alert: SafetyAlert, point?: LocationPoint | null): Promise<void>;
  async broadcastWarning(alert: SafetyAlert, point?: LocationPoint | null): Promise<void>;
  async handleEnvelope(env: MeshEnvelope): Promise<void>;
  async getPeers(): Promise<MeshPeer[]>;
}
```

`broadcastSOS()` steps:

1. Create envelope:
   - `kind: "sos"`,
   - `priority: 5`,
   - `hopLimit: 4`,
   - `expiresAt: now + 10 min`,
   - payload includes last known location and reason.
2. Sign envelope if key exists.
3. Save envelope to `mesh_outbox`.
4. Mark envelope seen locally.
5. Broadcast via selected transport.
6. Record delivery attempt `mesh_broadcast`.

`handleEnvelope()` steps:

1. Validate protocol version.
2. Validate required fields.
3. If expired, ignore.
4. If already seen, ignore.
5. Mark seen.
6. If signature enforcement enabled, verify signature.
7. If internet available:
   - POST `/safety/mesh/ingest`.
   - mark ingested on success.
8. If hop count < hop limit:
   - wait random 300-1500ms.
   - rebroadcast with `hopCount + 1`.
9. If kind is `sos`, show local relay notification/card:
   - "Relaying SOS for nearby user".
10. Do not start local SOS for relay device.

## 9. Implement server mesh ingest

Create:

```text
apps/server/src/modules/safety/models/MeshEnvelope.model.ts
apps/server/src/modules/safety/controllers/mesh.controller.ts
apps/server/src/modules/safety/services/MeshIngestService.ts
```

Endpoint:

```text
POST /safety/mesh/ingest
```

Request body: `MeshEnvelope`.

Server steps:

1. Validate envelope.
2. Reject expired envelope.
3. Dedupe by envelope ID.
4. If signature enforcement enabled, verify signature.
5. Store envelope.
6. If kind is `sos`:
   - find or create alert with `sourceTransport = "mesh"`.
   - attach last location from payload if present.
   - create delivery attempt with channel `mesh`.
   - call DeliveryGateway fanout.
   - emit `alert:mesh-relayed`.
7. If kind is `warning`:
   - create warning alert and fanout warning channels.
8. Return:

```json
{
  "ok": true,
  "ingested": true,
  "alertId": "alert-id"
}
```

Server model:

```ts
const MeshEnvelopeSchema = new Schema({
  envelopeId: { type: String, required: true, unique: true },
  originUserId: { type: String, index: true },
  kind: String,
  priority: Number,
  createdAtClient: Date,
  expiresAt: Date,
  hopCount: Number,
  hopLimit: Number,
  payload: Schema.Types.Mixed,
  signature: String,
  ingestedAt: { type: Date, default: Date.now },
});
```

## 10. Implement dashboard mesh badge

Update:

```text
apps/web/src/features/safety/components/DeliveryMatrix.tsx
apps/web/src/features/safety/components/MeshBadge.tsx
apps/web/src/features/safety/components/AlertTimeline.tsx
```

Show:

```text
Delivered via mesh relay
Origin device offline
Relayed by Device B
Hops: 1
Envelope ID: abc123
```

If exact relay info is unavailable, show:

```text
Mesh relay received by backend
```

## 11. Add retry loop

Mobile:

1. On network regain, call `OfflineSosCoordinator.retryPendingOfflineWork()`.
2. Flush local alerts not sent to backend.
3. Flush mesh outbox if needed.
4. Upload queued audio chunks from Feature 12.
5. Stop retry after max attempts unless user manually retries.

Server:

1. Dedupe prevents repeated mesh relay fanout.
2. Delivery gateway handles channel retry separately.

### Dependencies and Interactions

## Files created or changed

Mobile:

```text
apps/mobile/src/safety/offline/offline.types.ts
apps/mobile/src/safety/offline/NetworkStateService.ts
apps/mobile/src/safety/offline/OfflineStore.ts
apps/mobile/src/safety/offline/OfflineSosCoordinator.ts
apps/mobile/src/safety/offline/SmsFallbackService.ts
apps/mobile/src/safety/mesh/MeshEnvelope.ts
apps/mobile/src/safety/mesh/MeshService.ts
apps/mobile/src/safety/mesh/meshStore.ts
apps/mobile/src/safety/mesh/transports/MeshTransport.ts
apps/mobile/src/safety/mesh/transports/MockMeshTransport.ts
apps/mobile/src/safety/mesh/transports/BridgefyTransport.ts
apps/mobile/src/safety/mesh/transports/NearbyConnectionsTransport.android.ts
apps/mobile/src/safety/mesh/transports/MultipeerTransport.ios.ts
apps/mobile/android/app/src/main/java/.../DirectSmsModule.kt
apps/mobile/android/app/src/main/java/.../DirectSmsPackage.kt
```

Server:

```text
apps/server/src/modules/safety/mesh.types.ts
apps/server/src/modules/safety/models/MeshEnvelope.model.ts
apps/server/src/modules/safety/controllers/mesh.controller.ts
apps/server/src/modules/safety/services/MeshIngestService.ts
apps/server/src/modules/safety/services/AlertService.ts
apps/server/src/modules/safety/services/DeliveryGateway.ts
```

Web:

```text
apps/web/src/features/safety/components/MeshBadge.tsx
apps/web/src/features/safety/components/DeliveryMatrix.tsx
apps/web/src/features/safety/components/AlertTimeline.tsx
```

## Feature interactions

- Feature 1 provides last known location and local DB.
- Feature 11 fans out mesh-ingested alerts.
- Feature 12 starts local audio recording if LiveKit is unavailable.
- Feature 4 hidden panel shows offline/mesh status.
- Trigger features call SOS state machine; OfflineSosCoordinator handles backend failure path.

### Edge Cases and Risks

1. No internet and no nearby relay device means no remote delivery.
2. SMS unavailable on tablet/simulator.
3. iOS SMS composer requires user confirmation.
4. Android direct SMS permission may be denied.
5. Bluetooth permissions vary by OS version.
6. Bridgefy SDK may require account/API key.
7. Nearby Connections wrapper may be outdated.
8. Multipeer requires native iOS implementation.
9. Mesh messages can loop without dedupe.
10. Expired envelopes should not trigger late false alerts.
11. Fake/malicious mesh envelopes possible if signature enforcement disabled.
12. Relay device should not expose victim's full identity more than necessary.
13. Backend could receive duplicate mesh envelopes from multiple relays.
14. Mock mesh should be clearly isolated as demo mode.

Mitigations:

1. Use envelope IDs and `mesh_seen`.
2. Use TTL and hop limit.
3. Use signature field and plan to enforce it.
4. Use minimal payload.
5. Keep `MockMeshTransport` as reliable demo.
6. Show exact delivery state in dashboard.

# Implementation Order

1. Add offline/mesh types.
2. Add local offline tables.
3. Implement `NetworkStateService` with simulated offline.
4. Implement `SmsFallbackService` with Expo SMS composer.
5. Add Android direct SMS module if Android demo is planned.
6. Implement `MeshTransport` interface.
7. Implement `MockMeshTransport`.
8. Implement `MeshService` envelope creation/dedupe/forward.
9. Implement server `/safety/mesh/ingest`.
10. Connect `OfflineSosCoordinator` to SOS backend failure path.
11. Add dashboard mesh badge.
12. Test simulated two-device relay.
13. Attempt Bridgefy integration if time remains.
14. Attempt Android Nearby or iOS Multipeer only after mock mesh works.

# add tests

## Unit tests: network state

1. Simulated offline overrides real NetInfo.
2. Connected and reachable returns `online`.
3. Connected but not reachable returns `poor`.
4. Disconnected returns `offline`.
5. `mesh_only` simulation returns `mesh_only`.

## Unit tests: SMS fallback

1. Message with location includes Google Maps link.
2. Message without location says location unavailable.
3. Android direct SMS success returns `direct_sms_sent`.
4. Android direct SMS failure falls back to composer.
5. iOS uses composer.
6. SMS unavailable records `unavailable`.
7. Long message is shortened below configured character limit.

## Unit tests: mesh envelope

1. SOS envelope has priority 5.
2. Envelope expires after configured TTL.
3. Hop count starts at 0.
4. Payload includes location when available.
5. Invalid protocol version is rejected.
6. Expired envelope is ignored.
7. Seen envelope is ignored.
8. Hop count equal to hop limit is not rebroadcast.

## Unit tests: MeshService

1. Broadcast SOS saves envelope to outbox.
2. Broadcast SOS marks envelope seen.
3. Handle envelope with internet posts to ingest endpoint.
4. Handle envelope without internet rebroadcasts if hop limit allows.
5. Duplicate envelope is not forwarded twice.
6. Relay device does not start local SOS.

## Unit tests: server ingest

1. Valid SOS envelope creates alert with `sourceTransport = "mesh"`.
2. Duplicate envelope returns ok but does not create second alert.
3. Expired envelope rejected.
4. Warning envelope creates warning alert.
5. Invalid payload returns `400`.
6. DeliveryGateway is called once for new SOS envelope.

## Integration tests

1. Offline coordinator:
   - Mock backend failure.
   - Expected local alert saved, mesh broadcast called, SMS fallback called, audio fallback called.

2. Mock mesh relay:
   - Device A broadcasts.
   - Device B receives and posts ingest.
   - Server creates alert.

3. Dashboard:
   - Server emits `alert:mesh-relayed`.
   - Dashboard shows mesh badge.

## Manual tests

1. Open Device A and Device B.
2. Set Device A to simulated offline/mesh-only.
3. Keep Device B online.
4. Trigger SOS on Device A.
5. Confirm Device A saves alert locally and broadcasts mesh.
6. Confirm Device B receives envelope.
7. Confirm backend receives mesh ingest.
8. Confirm dashboard shows SOS delivered via mesh.
9. Confirm SMS fallback opens/sends as configured.
10. Turn Device A online and confirm queued work flushes.

# add acceptance criteria

## Feature-level acceptance criteria

1. Offline SOS is saved locally before any network attempt.
2. Backend failure path broadcasts a mesh SOS envelope.
3. Mesh envelope includes protocol version, ID, origin user, kind, priority, timestamps, TTL, hop limit, hop count, and payload.
4. Mesh service dedupes seen envelopes.
5. Mesh service ignores expired envelopes.
6. Mesh service rebroadcasts only while hop count is below hop limit.
7. Server exposes `POST /safety/mesh/ingest`.
8. Server dedupes mesh envelopes by ID.
9. Mesh-ingested SOS creates or updates alert with `sourceTransport = "mesh"`.
10. DeliveryGateway fans out after mesh ingest.
11. Dashboard displays mesh delivery badge.
12. SMS fallback uses Android direct SMS if available and configured.
13. iOS SMS fallback opens the system composer.
14. Offline audio recording fallback starts when LiveKit cannot stream.
15. Network regain triggers queued retry.
16. `MockMeshTransport` supports reliable hackathon demo.
17. Tests cover offline coordinator, SMS fallback, mesh envelope, server ingest, dedupe, and dashboard badge.

## Project-level acceptance criteria for this file

1. The original offline SMS + mesh intent is preserved.
2. The plan clearly separates real transports from mock/demo transport.
3. Implementation steps, dependencies, risks, tests, and acceptance criteria are explicit.
4. Future agents can implement the offline feature without additional architectural research.
