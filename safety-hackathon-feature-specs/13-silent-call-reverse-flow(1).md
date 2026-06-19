# Feature 13: Silent Call Reverse Flow

# Executive Summary

This file expands the silent-call reverse-flow plan into an implementation-ready blueprint.

The original revised accepted design is preserved: do not implement remote silent auto-answer and do not allow safe contacts to remotely activate the microphone. Instead, when the victim triggers SOS, the victim phone initiates a one-way audio stream, and the safe contact dashboard subscribes. This gives the safe contact the desired ability to listen after distress is sent without building a remote surveillance feature.

This feature is tightly coupled to Feature 12. Feature 12 implements the actual one-way audio streaming. This file specifies the reverse-call product behavior, gating rules, dashboard restrictions, UI wording, state transitions, safe-contact permissions, tests, and acceptance criteria that ensure the flow remains victim-initiated.

Primary implementation goal:

```text
Victim triggers SOS
  -> victim phone starts one-way audio stream
  -> safe contact dashboard shows Listen button/status
  -> safe contact subscribes
  -> safe contact cannot publish audio
  -> safe contact cannot remotely start microphone
```

Hackathon priority: demonstrate the safer reverse flow clearly and make the dashboard prove that listening is only available after SOS audio starts.

# Global Dependencies

## Required feature dependencies

- Feature 12 one-way audio stream.
- Feature 11 alert delivery channels with dashboard links.
- Alert state machine.
- Safe contact permissions.
- Web dashboard alert detail page.

## Required services/files from Feature 12

```text
apps/mobile/src/safety/audio/AudioStreamService.ts
apps/web/src/features/safety/components/AudioListener.tsx
apps/server/src/modules/safety/controllers/livekit.controller.ts
apps/server/src/modules/safety/services/LiveKitTokenService.ts
```

## Additional configuration

Safe contact permission flag:

```ts
type SafeContactPermissions = {
  canReceiveWarnings: boolean;
  canReceiveSOS: boolean;
  canRequestLocation: boolean;
  canAccessLiveAudioDuringSOS: boolean;
};
```

Default for demo safe contact:

```ts
canAccessLiveAudioDuringSOS: true
```

## Assumptions

1. The term "silent call" is implemented as one-way victim-started audio streaming, not cellular auto-answer.
2. Safe contact can listen only when SOS is active and audio stream/recording is active.
3. Safe contact cannot speak unless a future explicit two-way mode is added.
4. This feature should mainly enforce and document constraints around Feature 12.

### Expanded Implementation Plan

## 1. Define reverse-flow rules in shared types

Update:

```text
apps/mobile/src/safety/types.ts
apps/server/src/modules/safety/safety.types.ts
apps/web/src/features/safety/safety.types.ts
```

Add:

```ts
export type AudioAccessMode =
  | "none"
  | "victim_started_one_way"
  | "two_way_future_disabled";

export type AlertAudioPolicy = {
  alertId: string;
  accessMode: AudioAccessMode;
  safeContactCanListen: boolean;
  safeContactCanSpeak: boolean;
  safeContactCanStartMicrophone: boolean;
  startsOnlyAfterSos: boolean;
};
```

Policy for current feature:

```ts
const CURRENT_AUDIO_POLICY: AlertAudioPolicy = {
  alertId,
  accessMode: "victim_started_one_way",
  safeContactCanListen: true,
  safeContactCanSpeak: false,
  safeContactCanStartMicrophone: false,
  startsOnlyAfterSos: true,
};
```

## 2. Enforce server-side subscriber gating

Modify:

```text
apps/server/src/modules/safety/services/LiveKitTokenService.ts
```

Subscriber token generation rules:

1. Load alert by `alertId`.
2. Reject if alert does not exist.
3. Reject if alert type is not `sos`.
4. Reject if alert status is not active or recently active with audio still live.
5. Reject if `alert.audioStatus` is not `streaming` unless demo mode allows pre-join waiting.
6. Verify requester is safe contact for alert user.
7. Verify safe contact permission `canAccessLiveAudioDuringSOS`.
8. Generate subscriber token with:
   - `canSubscribe: true`,
   - `canPublish: false`.
9. Never generate a publisher token for safe contact.
10. Log subscriber token generation without logging token itself.

Expected failure responses:

```text
403 AUDIO_NOT_ALLOWED
409 AUDIO_NOT_STARTED
404 ALERT_NOT_FOUND
```

## 3. Enforce no remote microphone activation endpoint

Implementation agent must verify and document:

1. There is no endpoint like:
   - `POST /safety/alerts/:id/start-audio-remotely`
   - `POST /safety/users/:id/microphone/start`
2. Dashboard Listen button must not call a victim-device command.
3. Dashboard Listen button only requests subscriber token.
4. Mobile starts audio only from:
   - `AlertStateMachine.confirmSOS`,
   - local SOS trigger,
   - local demo SOS button.
5. Safe-contact location request must not start audio.

Add a defensive test to search route registry or API client mocks for forbidden remote mic endpoints if feasible.

## 4. Implement dashboard UX for reverse flow

Update:

```text
apps/web/src/features/safety/components/AudioListener.tsx
apps/web/src/features/safety/components/SafetyDashboard.tsx
apps/web/src/features/safety/components/AlertTimeline.tsx
```

Dashboard states:

```text
No SOS active:
  "Live audio unavailable. Audio starts only after SOS."

SOS active, audio not started:
  "Waiting for victim phone to start audio..."

SOS active, audio streaming:
  [Listen Live]

Listening:
  "Listening live. Your microphone is muted."

Audio ended:
  "Audio stream ended."

No permission:
  "This contact is not allowed to access live audio."
```

UI restrictions:

1. Do not show "Start Listening" before SOS unless it explains audio unavailable.
2. Do not show "Call silently" wording that implies remote auto-answer.
3. Button label should be:
   - `Listen Live Audio`
   - not `Start victim microphone`.
4. Display "one-way" or "your microphone is muted" for clarity.
5. No push-to-talk or unmute button in current version.

## 5. Implement mobile-side audio start guard

Modify:

```text
apps/mobile/src/safety/audio/AudioStreamService.ts
apps/mobile/src/safety/alerts/AlertStateMachine.ts
```

Rules:

1. `AudioStreamService.startForAlert(alertId)` must be called only after SOS activation.
2. Add input guard:

```ts
async startForAlert(alertId: string, context: { initiatedBy: "victim_sos" | "demo_sos" }) { ... }
```

3. Reject calls without valid context.
4. Do not expose a method named `startRemoteMicrophone`.
5. If future dashboard command system exists, explicitly ignore any audio-start command from remote contact.
6. Local demo button can trigger SOS, not direct audio start, unless inside hidden debug panel and clearly labeled.

## 6. Integrate delivery messages

Modify Feature 11 `AlertMessageComposer`:

1. SOS message should say:

```text
Live audio may be available after SOS starts: <dashboard link>
```

2. Do not say:

```text
Call silently to listen
```

3. If audio is already streaming, dashboard will show listener.
4. If audio not started, dashboard shows waiting state.

## 7. Add audit trail for listeners

Server:

Create or update model:

```text
apps/server/src/modules/safety/models/AudioAccessLog.model.ts
```

Schema:

```ts
const AudioAccessLogSchema = new Schema(
  {
    alertId: { type: String, required: true, index: true },
    contactId: { type: String, index: true },
    userId: { type: String, index: true },
    action: {
      type: String,
      enum: ["subscriber_token_issued", "subscriber_denied", "listen_started", "listen_ended"],
      required: true,
    },
    reason: String,
    createdAt: { type: Date, default: Date.now },
  }
);
```

Log:

1. Subscriber token issued.
2. Subscriber denied.
3. Dashboard connected if event available.
4. Dashboard disconnected if event available.

For hackathon, token-issued/denied logging is enough.

## 8. Demo script wording

Add to runbook:

```text
We do not let a safe contact remotely activate the phone microphone.
The reverse flow is victim-started:
1. Victim triggers SOS.
2. The phone starts one-way audio.
3. The safe contact can listen from the dashboard.
4. The safe contact's microphone is not published.
```

This helps judges understand the safer design while preserving the impressive audio-listening feature.

### Dependencies and Interactions

## Files created or changed

Mobile:

```text
apps/mobile/src/safety/audio/AudioStreamService.ts
apps/mobile/src/safety/alerts/AlertStateMachine.ts
apps/mobile/src/safety/types.ts
```

Server:

```text
apps/server/src/modules/safety/services/LiveKitTokenService.ts
apps/server/src/modules/safety/controllers/livekit.controller.ts
apps/server/src/modules/safety/models/AudioAccessLog.model.ts
apps/server/src/modules/safety/safety.types.ts
```

Web:

```text
apps/web/src/features/safety/components/AudioListener.tsx
apps/web/src/features/safety/components/SafetyDashboard.tsx
apps/web/src/features/safety/components/AlertTimeline.tsx
apps/web/src/features/safety/safety.types.ts
```

Docs:

```text
docs/hackathon-demo-script.md
```

## Feature interactions

- Feature 12 implements the audio stream.
- Feature 11 delivery messages link to dashboard listener.
- Trigger features activate SOS and thereby audio.
- Feature 3 location request must not activate audio.
- Feature 10 offline mode records local audio after SOS if live stream fails.

### Edge Cases and Risks

1. Safe contact opens dashboard before SOS.
2. Safe contact opens dashboard after SOS but before audio starts.
3. Mobile fails to start audio.
4. Audio status says streaming but LiveKit room has no track yet.
5. Safe contact lacks permission.
6. Subscriber token accidentally grants publish.
7. Dashboard UI accidentally exposes a remote start button.
8. Future command channel could accidentally allow remote mic start.
9. Multiple safe contacts listen simultaneously.
10. User resolves SOS while safe contact is listening.

Mitigations:

1. Server gating before subscriber token.
2. Dashboard waiting states.
3. Token grant tests.
4. No remote mic endpoint.
5. Audio access logs.
6. Resolve event disconnects web listener.

# Implementation Order

1. Confirm Feature 12 token service exists.
2. Add audio policy types.
3. Update LiveKit subscriber token service with strict gating.
4. Ensure subscriber grant cannot publish.
5. Update dashboard UI wording/states.
6. Add mobile guard requiring victim SOS context.
7. Verify no remote audio-start endpoint exists.
8. Add audio access logging.
9. Update delivery message wording.
10. Add tests.

# add tests

## Unit tests: server gating

1. Nonexistent alert:
   - Expected `404`.

2. Warning alert:
   - Expected subscriber token denied.

3. SOS inactive:
   - Expected denied or `409`.

4. SOS active but audio not started:
   - Expected `409 AUDIO_NOT_STARTED` unless demo waiting mode enabled.

5. Contact without live-audio permission:
   - Expected `403`.

6. Valid safe contact:
   - Expected subscriber token generated.

7. Subscriber grant:
   - Expected `canSubscribe = true`, `canPublish = false`.

8. Publisher endpoint:
   - Safe contact tries publisher endpoint.
   - Expected `403`.

## Unit tests: mobile guard

1. `startForAlert(alertId, { initiatedBy: "victim_sos" })`:
   - Expected allowed.

2. Missing context:
   - Expected rejected.

3. Unknown context:
   - Expected rejected.

4. Remote command tries audio start:
   - Expected ignored.

5. SOS cancelled before audio start:
   - Expected audio not started.

## Component tests: dashboard

1. No SOS:
   - Expected "Live audio unavailable. Audio starts only after SOS."

2. SOS waiting:
   - Expected "Waiting for victim phone to start audio..."

3. SOS streaming:
   - Expected "Listen Live Audio" button.

4. Listening:
   - Expected "Your microphone is muted."

5. No permission:
   - Expected permission error.

6. There is no "Start victim microphone" button.

## Integration tests

1. Victim SOS -> audio started -> safe contact subscriber token works.
2. Safe contact before SOS -> token denied.
3. Safe contact during warning -> token denied.
4. Safe contact cannot publish to LiveKit room.
5. Resolve SOS -> dashboard disconnects audio.

## Manual tests

1. Open dashboard before SOS.
2. Confirm no live audio listen is available.
3. Trigger SOS from victim phone.
4. Confirm phone starts audio.
5. Dashboard shows Listen Live Audio.
6. Click listen.
7. Confirm safe contact hears audio.
8. Confirm dashboard has no talk/unmute button.
9. Resolve SOS.
10. Confirm audio stops.

# add acceptance criteria

## Feature-level acceptance criteria

1. Safe contact cannot remotely activate microphone.
2. No backend endpoint exists for remote microphone start.
3. Mobile audio starts only from victim-side SOS/demo-SOS context.
4. Dashboard Listen button only requests subscriber token.
5. Subscriber token is issued only for active SOS with audio access permission.
6. Subscriber token cannot publish audio.
7. Dashboard clearly states audio is victim-started and one-way.
8. Dashboard has no safe-contact talk/unmute control.
9. Location request does not start audio.
10. Warning alert does not start audio.
11. Audio access attempts are logged.
12. Tests prove safe contact cannot get publisher token or start mic remotely.
13. Manual demo shows reverse flow after SOS.

## Project-level acceptance criteria for this file

1. The revised reverse-flow design is preserved.
2. The plan explicitly excludes remote silent auto-answer.
3. Feature 12 integration is clearly specified.
4. Tests and acceptance criteria enforce the safety boundary.
