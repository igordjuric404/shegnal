# Feature 9: Voice-Activated Custom Phrase

# Executive Summary

This file expands the voice-activated custom phrase plan into an implementation-ready blueprint.

The original intent is preserved: the user should be able to configure a custom or coded phrase and have the app trigger SOS when that phrase is detected. The existing plan proposes Picovoice Porcupine for offline wake-word detection and Rhino for optional speech-to-intent. This expanded specification defines package setup, model assets, permissions, trigger states, wake-only and wake-plus-intent modes, offline behavior, UI, demo fallbacks, tests, and acceptance criteria.

Primary implementation goal:

```text
User enables voice trigger
  -> app loads Picovoice wake-word model
  -> app listens while armed
  -> phrase is detected offline
  -> AlertStateMachine.startSOS("voice_phrase")
```

Hackathon priority: implement wake phrase detection in explicit armed mode. If custom phrase model generation takes too long, use a built-in or pre-generated phrase while the UI labels it as a configurable coded phrase.

# Global Dependencies

## Required project dependencies

- React Native / Expo dev build or bare app that supports native audio modules.
- Feature 4 hidden panel / trigger settings.
- Shared `AlertStateMachine`.
- Microphone permission.
- Physical device for testing.

## Mobile packages

```bash
yarn add @picovoice/porcupine-react-native @picovoice/react-native-voice-processor
```

Optional second-stage intent:

```bash
yarn add @picovoice/rhino-react-native
```

If the exact Rhino package name differs in current docs, use the official Picovoice React Native Rhino quickstart.

## Documentation references

- Porcupine React Native quickstart: https://picovoice.ai/docs/quick-start/porcupine-react-native/
- Porcupine React Native npm: https://www.npmjs.com/package/@picovoice/porcupine-react-native
- Rhino React Native quickstart: https://picovoice.ai/docs/quick-start/rhino-react-native/
- Expo Audio: https://docs.expo.dev/versions/latest/sdk/audio/

## Required environment variables

```env
EXPO_PUBLIC_PICOVOICE_ACCESS_KEY=
EXPO_PUBLIC_VOICE_TRIGGER_DEMO_KEYWORD=blue_umbrella
```

If access key should not be public in production, move provisioning to backend later. For hackathon, Expo public variable is acceptable if the key is demo-scoped.

## Required app configuration

iOS:

```json
{
  "ios": {
    "infoPlist": {
      "NSMicrophoneUsageDescription": "Used to detect your configured safety phrase while a walk is active."
    }
  }
}
```

Android:

```json
{
  "android": {
    "permissions": ["RECORD_AUDIO"]
  }
}
```

## Assumptions

1. Voice trigger is active only when user explicitly arms it or starts walk mode.
2. Voice detection should work offline after model/access key setup.
3. Trigger calls SOS, not warning.
4. Audio streaming from Feature 12 starts only after SOS, not during normal voice detection.
5. The voice trigger should not store raw audio.

### Expanded Implementation Plan

## 1. Define voice trigger types

Create:

```text
apps/mobile/src/safety/triggers/voicePhrase.types.ts
```

Types:

```ts
export type VoicePhraseTriggerStatus =
  | "disabled"
  | "permission_required"
  | "loading_model"
  | "armed"
  | "listening"
  | "detected"
  | "cooldown"
  | "error"
  | "unsupported";

export type VoicePhraseMode =
  | "wake_phrase_only"
  | "wake_phrase_plus_intent";

export type VoicePhraseConfig = {
  enabled: boolean;
  mode: VoicePhraseMode;
  displayPhrase: string;
  keywordAssetPath?: string;
  builtInKeyword?: string;
  sensitivity: number;
  cooldownMs: number;
  requireWalkActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type VoicePhraseDetectionEvent = {
  id: string;
  keywordIndex: number;
  phraseLabel: string;
  confidence?: number;
  detectedAt: string;
};
```

Default config:

```ts
export const DEFAULT_VOICE_PHRASE_CONFIG: VoicePhraseConfig = {
  enabled: false,
  mode: "wake_phrase_only",
  displayPhrase: "blue umbrella",
  builtInKeyword: "blue_umbrella",
  sensitivity: 0.65,
  cooldownMs: 15000,
  requireWalkActive: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};
```

## 2. Add config and asset storage

Create:

```text
apps/mobile/src/safety/triggers/VoicePhraseConfigStore.ts
apps/mobile/src/safety/triggers/VoicePhraseAssets.ts
```

Config methods:

```ts
export async function loadVoicePhraseConfig(): Promise<VoicePhraseConfig>;
export async function saveVoicePhraseConfig(config: VoicePhraseConfig): Promise<void>;
export async function clearVoicePhraseConfig(): Promise<void>;
```

Asset rules:

1. Put `.ppn` wake-word files under a native-bundled assets directory if using custom keyword.
2. Put `.rhn` Rhino context under assets if using intent mode.
3. For built-in keyword, store only label and sensitivity.
4. The UI may display "custom phrase" even if the hackathon build uses a pre-generated keyword asset.
5. Validate that asset exists before starting listener.

## 3. Implement microphone permission helper

Create:

```text
apps/mobile/src/safety/triggers/voicePermissions.ts
```

Methods:

```ts
export async function ensureMicrophonePermission(): Promise<{
  granted: boolean;
  canAskAgain?: boolean;
  statusText: string;
}>;
```

Steps:

1. Check current microphone permission.
2. If not granted and can ask again, request permission.
3. If denied:
   - set trigger status `permission_required`.
   - show UI instruction.
4. If permission API throws:
   - set status `error`.
5. Never start Picovoice manager without permission.

## 4. Implement `VoicePhraseTrigger`

Create:

```text
apps/mobile/src/safety/triggers/VoicePhraseTrigger.ts
```

Interface:

```ts
export class VoicePhraseTrigger {
  async start(): Promise<void>;
  async stop(): Promise<void>;
  async setArmed(armed: boolean): Promise<void>;
  async reloadConfig(): Promise<void>;
  getStatus(): VoicePhraseTriggerStatus;
}
```

Internal state:

```ts
type VoicePhraseInternalState = {
  status: VoicePhraseTriggerStatus;
  manager: unknown | null;
  config: VoicePhraseConfig | null;
  lastDetectionAtMs: number | null;
  cooldownUntilMs: number | null;
};
```

`start()` steps:

1. Load config.
2. If disabled, set status `disabled`.
3. If `requireWalkActive` is true and walk mode is not active, set status `disabled` or `armed_not_listening`.
4. Ensure microphone permission.
5. Set status `loading_model`.
6. Read Picovoice access key.
7. Initialize Porcupine manager:
   - Use `fromKeywordPaths` for custom `.ppn`.
   - Use built-in keyword constructor if available and configured.
8. Pass sensitivity.
9. Register detection callback.
10. Start manager.
11. Set status `listening`.

Detection callback steps:

1. Check cooldown.
2. Create `VoicePhraseDetectionEvent`.
3. Set status `detected`.
4. Call haptic feedback if available.
5. If mode is `wake_phrase_only`, call `AlertStateMachine.startSOS("voice_phrase")`.
6. If mode is `wake_phrase_plus_intent`, start Rhino intent capture.
7. Enter cooldown.
8. Return to listening after cooldown if still armed.

`stop()` steps:

1. Stop Picovoice manager if present.
2. Delete/release manager if SDK requires it.
3. Set manager null.
4. Set status `disabled` or `armed`.
5. Remove listeners.

## 5. Optional Rhino intent flow

Add only after wake-only mode is stable.

Flow:

```text
Wake phrase detected
  -> start Rhino manager/context
  -> listen for short follow-up command
  -> parse intent
  -> if intent = send_sos, trigger SOS
  -> if intent = cancel, stop
```

Implementation requirements:

1. Create a Rhino context with limited commands:
   - "send help"
   - "start alert"
   - "cancel"
2. Limit listening window to 5 seconds after wake phrase.
3. If no intent understood, do nothing or require second wake phrase.
4. Do not block wake-word manager from restarting.
5. For hackathon, wake-only mode is enough.

## 6. Add trigger settings UI

Update:

```text
apps/mobile/src/safety/ui/TriggerSettingsScreen.tsx
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
```

UI card:

```text
Voice Phrase Trigger
Status: Listening / Disabled / Permission Required / Error
Phrase: "blue umbrella"
Mode: Wake phrase only
[Enable]
[Disable]
[Test Trigger]
[Change Phrase]
```

Settings:

1. Phrase label text input.
2. Sensitivity slider.
3. Require walk active toggle.
4. Mode picker:
   - wake phrase only,
   - wake phrase + intent.
5. Asset status:
   - built-in phrase,
   - custom model loaded,
   - missing model.

`Test Trigger`:

1. Does not require speaking.
2. Calls internal detection handler with a fake event.
3. Useful for dashboard demo if microphone fails.

## 7. Integrate with walk mode

Rules:

1. Starting a walk can auto-arm voice trigger if enabled.
2. Stopping a walk stops listener if `requireWalkActive` is true.
3. SOS active should stop wake-word listener or leave it in cooldown to avoid repeated triggers.
4. If Feature 12 audio streaming starts, ensure Picovoice listener does not conflict with microphone access:
   - stop voice trigger before starting LiveKit/audio stream if necessary.

## 8. Add status/logging

Log events:

1. Microphone permission requested.
2. Permission denied.
3. Picovoice model loading started/succeeded/failed.
4. Voice trigger started/stopped.
5. Phrase detected.
6. SOS started from voice phrase.
7. SDK errors.

Do not log raw audio.

### Dependencies and Interactions

## Files created or changed

```text
apps/mobile/src/safety/triggers/voicePhrase.types.ts
apps/mobile/src/safety/triggers/VoicePhraseTrigger.ts
apps/mobile/src/safety/triggers/VoicePhraseConfigStore.ts
apps/mobile/src/safety/triggers/VoicePhraseAssets.ts
apps/mobile/src/safety/triggers/voicePermissions.ts
apps/mobile/src/safety/ui/TriggerSettingsScreen.tsx
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
apps/mobile/src/safety/types.ts
```

## Feature interactions

- Calls `AlertStateMachine.startSOS("voice_phrase")`.
- Feature 4 displays status and settings.
- Feature 11 delivers alert.
- Feature 12 audio starts after SOS; voice trigger should stop or release mic.
- Feature 1 walk mode can arm/disarm voice trigger.
- Feature 13 reverse audio flow works after SOS through Feature 12.

### Edge Cases and Risks

1. Picovoice access key missing or invalid.
2. Custom `.ppn` asset missing or not bundled.
3. Microphone permission denied.
4. LiveKit/audio recording conflicts with wake-word listener.
5. Background always-listening may not work reliably.
6. False positives from similar phrases.
7. False negatives in noisy environments.
8. Multiple audio modules competing for microphone.
9. Simulator microphone setup unreliable.
10. Battery drain if left listening too long.

Mitigations:

1. Use explicit armed/walk-active mode.
2. Use built-in or pre-generated phrase for demo.
3. Add test trigger button.
4. Stop voice trigger when SOS audio begins.
5. Show clear status and errors.
6. Use physical-device rehearsal.

# Implementation Order

1. Add alert reason `voice_phrase`.
2. Install Picovoice packages.
3. Add microphone permission strings.
4. Add voice trigger types/config store.
5. Implement permission helper.
6. Implement `VoicePhraseTrigger` with mocked detection callback.
7. Wire mocked detection to SOS and dashboard reason.
8. Add trigger settings UI and test trigger button.
9. Load actual Porcupine manager with built-in/pre-generated keyword.
10. Test on physical device.
11. Add optional Rhino flow only if time remains.
12. Add tests.

# add tests

## Unit tests: config

1. Default config loads when no saved config exists.
2. Saved config persists phrase label and sensitivity.
3. Invalid sensitivity is clamped or rejected.
4. Missing asset path sets status error.

## Unit tests: permission helper

Mock permission API.

1. Permission already granted:
   - Expected `granted: true`.

2. Permission denied but can ask:
   - Expected request called.

3. Permission denied permanently:
   - Expected `permission_required`.

4. Permission API throws:
   - Expected status text includes error.

## Unit tests: trigger service

Mock Porcupine manager.

1. Disabled config:
   - `start()` sets status `disabled`.

2. Missing access key:
   - `start()` sets status `error`.

3. Permission denied:
   - `start()` sets status `permission_required`.

4. Successful start:
   - manager created and started.
   - status `listening`.

5. Detection callback:
   - calls `AlertStateMachine.startSOS("voice_phrase")`.

6. Cooldown:
   - two detections inside cooldown trigger SOS once.

7. Stop:
   - manager stop/delete called.

8. SOS audio conflict:
   - when SOS starts, voice trigger stop is called before audio if configured.

## Component tests

1. Voice trigger card renders status.
2. Enable button calls `setArmed(true)`.
3. Disable button calls `setArmed(false)`.
4. Test trigger button calls detection handler.
5. Missing permission displays instruction.

## Manual tests

1. Install on physical device.
2. Enable microphone permission.
3. Open hidden panel and enable voice trigger.
4. Say phrase.
5. Confirm SOS triggers.
6. Confirm dashboard reason is `voice_phrase`.
7. Trigger SOS and confirm audio stream starts after voice detection.
8. Confirm voice listener stops or does not conflict with audio.
9. Test noisy room if possible.
10. Test offline mode after model initialization.

# add acceptance criteria

## Feature-level acceptance criteria

1. `VoicePhraseTrigger.ts` exists.
2. Voice trigger can be enabled/disabled from hidden panel or trigger settings.
3. Microphone permission is requested before listener starts.
4. Missing/denied microphone permission fails safely.
5. Picovoice Porcupine is initialized with configured keyword/model.
6. Detection callback triggers `AlertStateMachine.startSOS("voice_phrase")`.
7. Trigger has cooldown to prevent repeated SOS.
8. Trigger status is visible in hidden panel.
9. Test trigger button exists for demo fallback.
10. Voice listener stops or releases microphone when SOS audio stream starts if needed.
11. Works offline after model/access setup.
12. Tests cover config, permission, detection, cooldown, and UI status.
13. Manual device test confirms phrase triggers SOS.

## Project-level acceptance criteria for this file

1. The original voice-activated custom phrase intent is preserved.
2. The plan includes wake-only and optional wake-plus-intent modes.
3. Dependencies, model assets, permissions, risks, tests, and acceptance criteria are explicit.
