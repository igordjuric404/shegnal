# Feature 12: Turn On Microphone To Listen To Surroundings

# Executive Summary

This file expands the one-way audio stream plan into an implementation-ready blueprint.

The original accepted design is preserved: safe contacts must not remotely activate the victim's microphone. Instead, after the victim triggers SOS, the victim phone starts a one-way audio stream, and the safe-contact dashboard subscribes and listens. The safe contact cannot speak back by default. If live streaming fails because internet is unavailable, the app records local audio chunks and uploads them later.

The existing plan correctly proposes LiveKit for live audio and local recording fallback. This expanded specification defines the LiveKit token service, room naming, mobile publisher, web subscriber, audio state machine, fallback chunk recording, local storage, upload retry, dashboard behavior, microphone permission, integration with SOS, tests, and acceptance criteria.

Primary implementation goal:

```text
SOS becomes active
  -> mobile obtains LiveKit publisher token
  -> mobile publishes microphone audio only
  -> server emits audio started event
  -> dashboard obtains subscriber token
  -> safe contact listens to one-way audio
  -> if LiveKit fails/offline, mobile records local chunks and uploads later
```

Hackathon priority: make the live audio stream work in a controlled demo. Recording fallback is important but can be simpler than full encrypted evidence storage.

# Global Dependencies

## Required feature dependencies

- Shared `AlertStateMachine`.
- Feature 11 delivery channels for dashboard/audio links.
- Feature 1 latest location for context.
- Web dashboard alert detail page.
- Backend auth/demo user.
- LiveKit Cloud or self-hosted LiveKit server.

## Mobile packages

```bash
yarn add @livekit/react-native livekit-client expo-audio expo-secure-store expo-sqlite
```

LiveKit React Native may require additional installation steps, native permissions, WebRTC dependencies, or Expo config plugins depending on SDK version and project setup.

## Server packages

```bash
yarn add livekit-server-sdk
```

## Web packages

```bash
yarn add livekit-client @livekit/components-react
```

If avoiding LiveKit React components, use `livekit-client` directly.

## Documentation references

- LiveKit React Native SDK: https://docs.livekit.io/transport/sdk-platforms/react-native/
- LiveKit tokens and grants: https://docs.livekit.io/frontends/reference/tokens-grants/
- LiveKit Node server SDK: https://www.npmjs.com/package/livekit-server-sdk
- Expo Audio: https://docs.expo.dev/versions/latest/sdk/audio/

## Environment variables

Server:

```env
LIVEKIT_URL=wss://your-livekit-host
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
SAFETY_AUDIO_ROOM_PREFIX=sos
SAFETY_AUDIO_RECORDING_FALLBACK_ENABLED=true
SAFETY_AUDIO_CHUNK_SECONDS=15
```

Mobile:

```env
EXPO_PUBLIC_LIVEKIT_URL=wss://your-livekit-host
EXPO_PUBLIC_AUDIO_DEMO_MODE=true
```

Web:

```env
NEXT_PUBLIC_LIVEKIT_URL=wss://your-livekit-host
NEXT_PUBLIC_SAFETY_DASHBOARD_BASE_URL=
```

## Required permissions/config

iOS:

```json
{
  "ios": {
    "infoPlist": {
      "NSMicrophoneUsageDescription": "Used to stream audio to trusted contacts after you trigger SOS.",
      "UIBackgroundModes": ["audio"]
    }
  }
}
```

Android:

```json
{
  "android": {
    "permissions": [
      "RECORD_AUDIO",
      "FOREGROUND_SERVICE",
      "FOREGROUND_SERVICE_MICROPHONE"
    ]
  }
}
```

Expo Audio background recording may require config plugin settings depending on the SDK version. For hackathon demo, foreground SOS screen is acceptable if background mode becomes difficult.

## Assumptions

1. Audio starts only after victim-side SOS activation.
2. Safe contact cannot remotely start audio.
3. Safe contact cannot speak back by default.
4. LiveKit rooms are short-lived and tied to alert IDs.
5. Publisher and subscriber tokens have different grants.
6. If internet is unavailable, record local audio chunks and upload later.

### Expanded Implementation Plan

## 1. Define audio types

Create:

```text
apps/mobile/src/safety/audio/audio.types.ts
apps/server/src/modules/safety/audio.types.ts
apps/web/src/features/safety/audio.types.ts
```

Types:

```ts
export type AudioStreamStatus =
  | "idle"
  | "requesting_permission"
  | "requesting_token"
  | "connecting"
  | "streaming"
  | "recording_fallback"
  | "uploading_chunks"
  | "stopped"
  | "failed";

export type AudioRoomRole = "publisher" | "subscriber";

export type LiveAudioRoom = {
  alertId: string;
  roomName: string;
  publisherIdentity: string;
  subscriberIdentityPrefix: string;
  createdAt: string;
  endedAt?: string;
};

export type AudioChunk = {
  id: string;
  alertId: string;
  localUri: string;
  durationSeconds: number;
  sizeBytes?: number;
  status: "recording" | "queued" | "uploading" | "uploaded" | "failed";
  createdAt: string;
  uploadedAt?: string;
  error?: string;
};
```

## 2. Add server audio/LiveKit token service

Create:

```text
apps/server/src/modules/safety/services/LiveKitTokenService.ts
apps/server/src/modules/safety/controllers/livekit.controller.ts
apps/server/src/modules/safety/models/AudioRoom.model.ts
```

Routes:

```text
POST /safety/livekit/alert/:alertId/publisher-token
POST /safety/livekit/alert/:alertId/subscriber-token
POST /safety/alerts/:alertId/audio-started
POST /safety/alerts/:alertId/audio-ended
GET  /safety/alerts/:alertId/audio-status
```

Room naming:

```ts
function getAudioRoomName(alertId: string): string {
  return `${process.env.SAFETY_AUDIO_ROOM_PREFIX || "sos"}_${alertId}`;
}
```

Publisher token grant:

```ts
{
  roomJoin: true,
  room: roomName,
  canPublish: true,
  canSubscribe: false,
  canPublishData: true
}
```

Subscriber token grant:

```ts
{
  roomJoin: true,
  room: roomName,
  canPublish: false,
  canSubscribe: true,
  canPublishData: false
}
```

Server token endpoint steps:

Publisher:

1. Authenticate victim/mobile user.
2. Load alert by `alertId`.
3. Verify alert belongs to victim user.
4. Verify alert status is `active` or `pending_sos_audio`.
5. Generate token identity `victim_audio_${userId}_${alertId}`.
6. Generate LiveKit access token with publisher grant.
7. Save or upsert `AudioRoom`.
8. Return token and room name.

Subscriber:

1. Authenticate safe contact/dashboard user or allow demo.
2. Load alert.
3. Verify safe contact is authorized for that alert.
4. Generate subscriber identity `safe_contact_${contactId}_${alertId}`.
5. Generate token with subscriber grant.
6. Return token and room name.

`audio-started` steps:

1. Verify publisher user.
2. Mark alert `audioStatus = "streaming"`.
3. Store `audioRoomName`.
4. Emit `alert:audio-started` to dashboard.
5. Optionally trigger delivery update so messages include audio link.

`audio-ended` steps:

1. Mark audio status ended/stopped.
2. Emit `alert:audio-ended`.

## 3. Implement mobile `LiveKitClient`

Create:

```text
apps/mobile/src/safety/audio/LiveKitClient.ts
```

Responsibilities:

1. Wrap LiveKit SDK connection.
2. Request microphone permission if needed.
3. Connect to room.
4. Publish microphone audio only.
5. Listen for connection state changes.
6. Disconnect cleanly.

Interface:

```ts
export class LiveKitClient {
  async connectAsPublisher(input: {
    url: string;
    token: string;
  }): Promise<void>;

  async publishMicrophone(): Promise<void>;
  async disconnect(): Promise<void>;
  isConnected(): boolean;
}
```

Implementation steps:

1. Initialize LiveKit/react-native dependencies according to SDK docs.
2. Connect to `LIVEKIT_URL` with token.
3. Enable local microphone track.
4. Publish audio track only.
5. Disable camera/video.
6. On connection failure, throw controlled error.
7. On disconnect, stop local tracks.
8. Do not keep microphone active after stop.

## 4. Implement mobile `AudioStreamService`

Create:

```text
apps/mobile/src/safety/audio/AudioStreamService.ts
```

Interface:

```ts
export class AudioStreamService {
  async startForAlert(alertId: string): Promise<void>;
  async stop(reason?: string): Promise<void>;
  getStatus(): AudioStreamStatus;
}
```

`startForAlert()` steps:

1. If already streaming for same alert, return idempotently.
2. If streaming for different alert, stop previous stream first.
3. Set status `requesting_permission`.
4. Request/check microphone permission.
5. If permission denied:
   - set status `failed`.
   - start recording fallback only if recording permission is also unavailable? Usually same permission, so fallback may not work.
   - notify alert service audio failed.
6. Set status `requesting_token`.
7. POST `/safety/livekit/alert/:alertId/publisher-token`.
8. Set status `connecting`.
9. Call `LiveKitClient.connectAsPublisher`.
10. Call `publishMicrophone`.
11. Set status `streaming`.
12. POST `/safety/alerts/:alertId/audio-started`.
13. Update hidden panel/audio status store.
14. If any token/network/LiveKit step fails:
   - set status `recording_fallback`.
   - call `AudioRecorderFallback.startForAlert(alertId)`.
   - notify server if possible.

`stop()` steps:

1. If LiveKit streaming, disconnect.
2. If recording fallback active, stop recorder.
3. POST `/safety/alerts/:alertId/audio-ended` if network available.
4. Set status `stopped`.
5. Release microphone resources.
6. Clear active alert ID.

## 5. Implement recording fallback

Create:

```text
apps/mobile/src/safety/audio/AudioRecorderFallback.ts
apps/mobile/src/safety/audio/audioChunkStore.ts
```

SQLite table:

```sql
CREATE TABLE IF NOT EXISTS audio_chunks (
  id TEXT PRIMARY KEY,
  alert_id TEXT NOT NULL,
  local_uri TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL,
  size_bytes INTEGER,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  uploaded_at TEXT,
  error TEXT
);

CREATE INDEX IF NOT EXISTS idx_audio_chunks_alert_status
ON audio_chunks(alert_id, status);
```

Recording behavior:

1. Record chunks of 15 seconds by default.
2. Store each completed chunk locally.
3. Mark chunk `queued`.
4. If network returns, upload chunk.
5. Stop recording when SOS is resolved/cancelled or max duration reached.

Interface:

```ts
export class AudioRecorderFallback {
  async startForAlert(alertId: string): Promise<void>;
  async stop(): Promise<void>;
  async uploadQueuedChunks(): Promise<void>;
}
```

Implementation options:

1. Use `expo-audio` recording APIs.
2. If expo-audio integration is difficult, use the project's existing audio library or temporarily stub file creation for demo.

Upload endpoint:

```text
POST /safety/alerts/:alertId/audio-chunks
```

For hackathon, store uploaded chunks in local server storage or object storage stub.

Chunk upload steps:

1. Create multipart form data.
2. Include chunk metadata:
   - chunk ID,
   - alert ID,
   - duration,
   - createdAt.
3. Server stores file or logs receipt.
4. Mark chunk uploaded.

## 6. Integrate with AlertStateMachine

Modify:

```text
apps/mobile/src/safety/alerts/AlertStateMachine.ts
```

SOS flow:

```ts
const alert = await AlertApi.createSOS(...);

await Promise.allSettled([
  AudioStreamService.startForAlert(alert.id),
  MeshService.broadcastSOS(alert, point),
]);
```

Rules:

1. Audio starts after SOS alert is created locally/server-side.
2. If backend alert creation fails but local alert exists, fallback recording should still start.
3. If SOS is cancelled during countdown, audio must not start.
4. If SOS is resolved, audio must stop.
5. If user triggers SOS twice, audio should not start twice.

## 7. Implement web subscriber

Create:

```text
apps/web/src/features/safety/components/AudioListener.tsx
apps/web/src/features/safety/hooks/useAlertAudioRoom.ts
```

UI states:

```text
Live Audio
[Not started]
[Connecting...]
[Listening live from Ana's phone]
[Audio stream ended]
[Audio unavailable - recorded evidence queued]
[Error: <message>]
```

Subscriber flow:

1. When alert detail opens, check alert `audioStatus`.
2. If audio is streaming or user clicks "Listen":
   - call `/safety/livekit/alert/:alertId/subscriber-token`.
   - connect to LiveKit room.
   - subscribe to remote audio track.
   - attach track to audio element.
3. If no audio tracks appear within 10 seconds, show "Waiting for phone audio".
4. On `alert:audio-started` socket event, auto-connect or show button.
5. On `alert:audio-ended`, disconnect and show ended.
6. Safe contact must not publish audio; token must not allow publish.

## 8. Add dashboard/audio links to delivery messages

Modify Feature 11 `AlertMessageComposer`:

1. For SOS alerts, include dashboard URL with audio listener.
2. Use:

```text
https://dashboard/safety/alerts/:alertId
```

3. Do not expose raw LiveKit token in message.
4. Subscriber token must be generated only after dashboard auth/check.

## 9. Add local and dashboard status indicators

Mobile hidden panel:

```text
Audio
Status: streaming / recording fallback / failed
Room: sos_alertId
Queued chunks: 3
[Stop Audio]
[Upload Chunks]
```

Dashboard:

```text
Audio status: live / ended / fallback recorded
LiveKit room: hidden or debug only
Subscriber connected: yes/no
```

### Dependencies and Interactions

## Files created or changed

Mobile:

```text
apps/mobile/src/safety/audio/audio.types.ts
apps/mobile/src/safety/audio/AudioStreamService.ts
apps/mobile/src/safety/audio/AudioRecorderFallback.ts
apps/mobile/src/safety/audio/LiveKitClient.ts
apps/mobile/src/safety/audio/audioChunkStore.ts
apps/mobile/src/safety/alerts/AlertStateMachine.ts
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
```

Server:

```text
apps/server/src/modules/safety/audio.types.ts
apps/server/src/modules/safety/controllers/livekit.controller.ts
apps/server/src/modules/safety/services/LiveKitTokenService.ts
apps/server/src/modules/safety/models/AudioRoom.model.ts
apps/server/src/modules/safety/controllers/audioChunk.controller.ts
apps/server/src/modules/safety/services/AlertService.ts
```

Web:

```text
apps/web/src/features/safety/components/AudioListener.tsx
apps/web/src/features/safety/hooks/useAlertAudioRoom.ts
apps/web/src/features/safety/components/SafetyDashboard.tsx
apps/web/src/features/safety/components/AlertTimeline.tsx
```

## Feature interactions

- Trigger features initiate SOS; SOS starts audio.
- Feature 10 offline mode starts recording fallback if LiveKit fails.
- Feature 11 messages include dashboard/audio URL.
- Feature 13 reverse flow is implemented by this one-way stream.
- Feature 9 voice trigger may need to stop to release microphone before LiveKit starts.

### Edge Cases and Risks

1. Microphone permission denied.
2. LiveKit token endpoint fails.
3. LiveKit connection fails.
4. Mobile has no internet after SOS.
5. Safe contact opens dashboard before audio starts.
6. Safe contact joins after audio ended.
7. App enters background and audio stops depending on OS/config.
8. Voice trigger or another audio module holds microphone.
9. Repeated SOS creates multiple rooms.
10. Alert is resolved while stream is connecting.
11. Local recording chunks grow too large.
12. Uploading chunks fails repeatedly.
13. Web browser autoplay restrictions may block audio until user interacts.
14. Subscriber token accidentally allows publishing.

Mitigations:

1. Start audio only after SOS.
2. Use explicit token grants.
3. Add fallback recording.
4. Limit chunk duration and retention.
5. Add manual "Listen" button to satisfy browser autoplay rules.
6. Stop voice trigger before starting LiveKit.
7. Make start/stop idempotent.

# Implementation Order

1. Add audio types.
2. Add LiveKit env vars and server token service.
3. Add publisher/subscriber token endpoints.
4. Add mobile `LiveKitClient`.
5. Add mobile `AudioStreamService`.
6. Add web `AudioListener`.
7. Integrate `AudioStreamService.startForAlert()` into SOS flow.
8. Add server `audio-started/audio-ended` endpoints and socket events.
9. Add dashboard status.
10. Add recording fallback.
11. Add audio chunk upload.
12. Add message composer audio/dashboard link.
13. Add tests and manual demo checklist.

# add tests

## Unit tests: server token service

1. Publisher token:
   - Input: valid active alert and victim user.
   - Expected token grant can publish and cannot subscribe.

2. Subscriber token:
   - Input: valid safe contact.
   - Expected token grant can subscribe and cannot publish.

3. Unauthorized publisher:
   - Expected `403`.

4. Unauthorized subscriber:
   - Expected `403`.

5. Room name:
   - Alert ID `abc123`.
   - Expected `sos_abc123` or configured prefix.

6. Missing LiveKit env:
   - Expected controlled error.

## Unit tests: mobile AudioStreamService

Mock permission, API, LiveKitClient, fallback recorder.

1. Successful start:
   - Expected statuses: requesting_permission -> requesting_token -> connecting -> streaming.
   - Expected `audio-started` API called.

2. Permission denied:
   - Expected status `failed`.
   - Expected no LiveKit connect.

3. Token request fails:
   - Expected fallback recorder starts.

4. LiveKit connect fails:
   - Expected fallback recorder starts.

5. Start twice same alert:
   - Expected one connection.

6. Stop:
   - Expected LiveKit disconnect and `audio-ended` call.

7. SOS resolved while connecting:
   - Expected connection cancelled or immediately stopped.

## Unit tests: recording fallback

1. Start creates chunk loop.
2. Completed chunk is stored as queued.
3. Stop ends recording.
4. Upload success marks chunk uploaded.
5. Upload failure marks failed and keeps local URI.
6. Max chunk retention deletes old uploaded chunks only.

## Component tests: web AudioListener

1. Initial state not started.
2. On `audio-started`, fetches subscriber token.
3. Token fetch failure shows error.
4. Remote track attaches to audio element.
5. `audio-ended` disconnects and shows ended.
6. Browser autoplay fallback shows "Click to listen" button.

## Integration tests

1. SOS created -> publisher token generated.
2. Mobile starts audio -> server emits `alert:audio-started`.
3. Dashboard receives event -> subscriber connects.
4. Resolve alert -> mobile stops -> dashboard sees ended.
5. Offline LiveKit failure -> recording chunk queued.

## Manual tests

1. Start server, web, mobile, and LiveKit.
2. Trigger SOS from hidden panel.
3. Confirm mobile status becomes streaming.
4. Open dashboard alert page.
5. Click Listen if required.
6. Confirm safe contact hears phone microphone.
7. Resolve SOS.
8. Confirm audio stops.
9. Simulate LiveKit failure.
10. Confirm local recording fallback starts and queued chunks appear.

# add acceptance criteria

## Feature-level acceptance criteria

1. Server exposes publisher and subscriber token endpoints.
2. Publisher tokens allow publish but not subscribe.
3. Subscriber tokens allow subscribe but not publish.
4. Mobile `AudioStreamService.startForAlert(alertId)` starts after SOS.
5. Mobile publishes microphone audio only.
6. Safe contact dashboard can subscribe and listen.
7. Safe contact cannot speak back by default.
8. Audio start emits dashboard event.
9. Resolving/cancelling SOS stops audio.
10. LiveKit failure starts recording fallback if microphone permission exists.
11. Recording fallback stores local chunks.
12. Queued chunks can be uploaded later.
13. Delivery messages include dashboard/audio link, not raw token.
14. Tests cover token grants, mobile start/stop/fallback, web subscriber, and integration flow.
15. Manual demo proves dashboard hears phone microphone after SOS.

## Project-level acceptance criteria for this file

1. The accepted one-way audio design is preserved.
2. Remote microphone activation is excluded.
3. Implementation details are complete for server, mobile, web, fallback, and tests.
4. Risks and sequencing are documented.
