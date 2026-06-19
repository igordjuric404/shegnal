# Feature 13: Silent Call Reverse Flow

## Revised Accepted Design

Implement:

```text
SOS triggered by victim
  -> victim phone publishes one-way audio
  -> safe contact dashboard subscribes
```

Do not implement remote silent auto-answer. This preserves the feature impact without building remote spyware behavior.

Safe contact cannot start audio from the dashboard. Audio starts only after victim-side SOS activation.

## Files

Same as Feature 12:

```text
apps/mobile/src/safety/audio/AudioStreamService.ts
apps/web/src/features/safety/components/AudioListener.tsx
apps/server/src/modules/safety/controllers/livekit.controller.ts
```

## Acceptance Criteria

- Safe contact can hear surroundings after SOS.
- Safe contact cannot speak unless later two-way mode is enabled.
- Safe contact cannot remotely activate the microphone.
