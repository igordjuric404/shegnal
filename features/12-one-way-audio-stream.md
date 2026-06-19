# Feature 12: Turn On Microphone To Listen To Surroundings

## Accepted Revised Design

Do not let contacts remotely activate mic. Instead:

```text
Victim triggers SOS
  -> victim phone starts one-way audio stream
  -> safe contact dashboard listens
  -> safe contact cannot speak back by default
```

## Implementation

Use LiveKit for live stream, local recording fallback.

```ts
await AlertStateMachine.startSOS(reason);
await AudioStreamService.startForAlert(alert.id);
```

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

Mobile UI:

- Show tiny “walk recording active” or hidden debug indicator in demo panel.
- Haptic confirmation after stream starts.
- If offline: “Recording locally, 3 chunks queued.”

Web UI:

```text
Live Audio
[ Connecting... ]
[ Listening live from Ana's phone ]
[ Audio stream ended ]
```

Offline fallback:

```text
SOS active
  -> Try LiveKit
  -> If no internet, record encrypted 15-second chunks
  -> Store chunk metadata in SQLite
  -> Upload chunks when online
```

## Files

```text
apps/mobile/src/safety/audio/AudioStreamService.ts
apps/mobile/src/safety/audio/AudioRecorderFallback.ts
apps/mobile/src/safety/audio/LiveKitClient.ts
apps/web/src/features/safety/components/AudioListener.tsx
apps/server/src/modules/safety/controllers/livekit.controller.ts
apps/server/src/modules/safety/services/LiveKitTokenService.ts
```

## Acceptance Criteria

- Safe contact hears live microphone after SOS.
- Stream starts automatically after SOS.
- Resolve SOS stops stream.
- If LiveKit fails, app records local audio and shows “queued evidence chunks.”
