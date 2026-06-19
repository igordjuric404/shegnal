# Feature 8: Volume Button Trigger

# Executive Summary

This file expands the volume-button trigger plan into an implementation-ready blueprint.

The original intent is preserved: detect a discreet volume-button pattern such as three quick Volume Up presses and trigger SOS. The existing plan correctly notes that iOS does not expose arbitrary hardware-button events, but volume changes can be observed through a library such as `react-native-volume-manager`. This expanded specification defines the foreground/armed hackathon approach, event handling, debounce, volume reset, status UI, platform guards, false-positive mitigation, tests, and acceptance criteria.

Primary implementation goal:

```text
App is armed
  -> volume listener observes rapid volume changes
  -> three changes within configured window are treated as volume pattern
  -> trigger AlertStateMachine.startSOS("volume_pattern")
  -> reset volume and enter cooldown
```

Hackathon priority: make this work in foreground/armed mode on a physical device. It should be presented as an experimental trigger, not the most reliable trigger.

# Global Dependencies

## Required project dependencies

- React Native mobile app with native modules.
- Feature 4 hidden panel/settings screen.
- Shared `AlertStateMachine`.
- Physical iOS/Android device for testing.

## Mobile packages

```bash
yarn add react-native-volume-manager
```

Alternative if this package has integration issues:

```bash
yarn add react-native-volume-listener
```

## Documentation references

- `react-native-volume-manager` package: https://www.npmjs.com/package/react-native-volume-manager
- Apple AVAudioSession `outputVolume`: https://developer.apple.com/documentation/avfaudio/avaudiosession/outputvolume

## Assumptions

1. Trigger is active only while the app is foregrounded or explicitly armed.
2. Pattern is based on volume-change events, not raw hardware-key events.
3. Resetting volume to midpoint is acceptable for hackathon demo.
4. The trigger should call SOS with reason `volume_pattern`.

### Expanded Implementation Plan

## 1. Define volume trigger types

Create:

```text
apps/mobile/src/safety/triggers/volumeButton.types.ts
```

Types:

```ts
export type VolumeButtonTriggerStatus =
  | "disabled"
  | "armed"
  | "listening"
  | "matched"
  | "cooldown"
  | "error"
  | "unsupported";

export type VolumeButtonTriggerConfig = {
  enabled: boolean;
  requiredPresses: number;
  windowMs: number;
  cooldownMs: number;
  resetVolumeLevel: number;
  minDeltaToCount?: number;
  preserveOriginalVolume: boolean;
};

export type VolumePressEvent = {
  atMs: number;
  volume: number;
  direction: "up" | "down" | "unknown";
};
```

Default config:

```ts
export const DEFAULT_VOLUME_BUTTON_CONFIG: VolumeButtonTriggerConfig = {
  enabled: false,
  requiredPresses: 3,
  windowMs: 1200,
  cooldownMs: 10000,
  resetVolumeLevel: 0.5,
  minDeltaToCount: 0.01,
  preserveOriginalVolume: true,
};
```

## 2. Implement config store

Create:

```text
apps/mobile/src/safety/triggers/VolumeButtonConfigStore.ts
```

Methods:

```ts
export async function loadVolumeButtonConfig(): Promise<VolumeButtonTriggerConfig>;
export async function saveVolumeButtonConfig(config: VolumeButtonTriggerConfig): Promise<void>;
```

Rules:

1. Default is disabled.
2. Hidden panel can enable it for demo.
3. Store config in SecureStore or SQLite.
4. Validate values:
   - `requiredPresses` between 2 and 5.
   - `windowMs` between 500 and 3000.
   - `resetVolumeLevel` between 0.1 and 0.9.
   - `cooldownMs` at least 3000.

## 3. Implement `VolumeButtonTrigger`

Create:

```text
apps/mobile/src/safety/triggers/VolumeButtonTrigger.ts
```

Interface:

```ts
export class VolumeButtonTrigger {
  async start(): Promise<void>;
  async stop(): Promise<void>;
  async setArmed(armed: boolean): Promise<void>;
  getStatus(): VolumeButtonTriggerStatus;
  getRecentPresses(): VolumePressEvent[];
}
```

Internal state:

```ts
type VolumeButtonInternalState = {
  status: VolumeButtonTriggerStatus;
  recentPresses: VolumePressEvent[];
  lastVolume: number | null;
  originalVolume: number | null;
  subscription: { remove: () => void } | null;
  cooldownUntilMs: number | null;
};
```

`start()` steps:

1. Load config.
2. If disabled, set status `disabled` and return.
3. Check platform support:
   - if `VolumeManager` import fails, set `unsupported`.
4. Read current volume if API supports it.
5. Store original volume if `preserveOriginalVolume`.
6. Set system volume to reset level, usually `0.5`, so both up and down presses can be detected.
7. Add volume listener.
8. Set status `listening`.
9. Update hidden panel trigger status.

Listener steps:

1. On event, get `volume`.
2. If currently in cooldown, ignore.
3. Compare against `lastVolume` to infer direction.
4. Ignore if delta is smaller than `minDeltaToCount`.
5. Create `VolumePressEvent`.
6. Push to `recentPresses`.
7. Keep only events within `windowMs`.
8. If count >= `requiredPresses`, call `handleMatch()`.
9. Reset volume to configured midpoint after a short delay.
10. Update `lastVolume`.

`handleMatch()` steps:

1. Set status `matched`.
2. Clear recent presses.
3. Call `AlertStateMachine.startSOS("volume_pattern")`.
4. Enter cooldown:
   - `cooldownUntilMs = now + cooldownMs`.
5. Optional haptic feedback.
6. After cooldown, return to listening if still armed.

`stop()` steps:

1. Remove volume listener.
2. If preserve original volume and original exists, restore it.
3. Clear recent presses.
4. Set status `disabled` or `armed` depending on config.

## 4. Add UI controls

Update:

```text
apps/mobile/src/safety/ui/TriggerSettingsScreen.tsx
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
```

UI card:

```text
Volume Button Trigger
Status: Listening / Disabled / Unsupported
Pattern: 3 presses in 1.2 seconds
[Enable for Demo]
[Test Detection]
[Disable]
```

Advanced settings:

1. Required presses.
2. Time window.
3. Cooldown.
4. Reset volume level.
5. Preserve original volume toggle.

Debug overlay:

```text
Recent volume events:
18:03:21 up 0.56
18:03:21 up 0.62
18:03:22 up 0.68
Match: yes
```

## 5. Add platform guards

Rules:

1. Android and iOS can attempt the trigger.
2. Web must show unsupported.
3. Simulator may not produce physical volume events; show manual test path.
4. If the library throws during `setVolume`, continue listening if possible.
5. If volume listener cannot be added, set status `unsupported`.

## 6. Add demo fallback

Because real volume events can be flaky, add a hidden debug button:

```text
Simulate Volume Press
```

It calls internal `handleVolumeEvent({ volume: nextValue })`.

This is not the main demo, but it allows the dashboard path to be shown if device volume capture fails.

### Dependencies and Interactions

## Files created or changed

```text
apps/mobile/src/safety/triggers/volumeButton.types.ts
apps/mobile/src/safety/triggers/VolumeButtonTrigger.ts
apps/mobile/src/safety/triggers/VolumeButtonConfigStore.ts
apps/mobile/src/safety/ui/TriggerSettingsScreen.tsx
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
apps/mobile/src/safety/triggers/TriggerDebugOverlay.tsx
apps/mobile/src/safety/types.ts
```

## Feature interactions

- Calls `AlertStateMachine.startSOS("volume_pattern")`.
- Feature 4 displays status and settings.
- Feature 11 delivers alert with reason `volume_pattern`.
- Feature 12 starts one-way audio after SOS.
- Feature 6 debug overlay can be reused for trigger events.

### Edge Cases and Risks

1. iOS may not provide reliable background volume events.
2. Resetting volume changes user volume unexpectedly.
3. System volume HUD may appear.
4. Silent mode/ringer volume differs from media volume.
5. Headphones/Bluetooth devices can change volume behavior.
6. Repeated listener events may fire for one press.
7. Setting volume inside listener can create extra listener events.
8. Volume already at max/min prevents further changes in that direction.
9. App review concerns are irrelevant for hackathon but implementation remains experimental.
10. Simulator testing is unreliable.

Mitigations:

1. Use midpoint reset.
2. Debounce events.
3. Use cooldown.
4. Provide visual debug overlay.
5. Provide manual simulate-press fallback.
6. Restore original volume on stop when possible.

# Implementation Order

1. Add alert reason `volume_pattern`.
2. Install and verify `react-native-volume-manager`.
3. Add volume trigger types and default config.
4. Add config store.
5. Implement trigger service with mocked event handler first.
6. Add UI enable/disable card.
7. Wire match to `AlertStateMachine.startSOS("volume_pattern")`.
8. Add real volume listener.
9. Add midpoint reset and cooldown.
10. Tune on physical device.
11. Add tests and manual checklist.

# add tests

## Unit tests: press window

1. Three events within 1200ms:
   - Expected: match true.

2. Three events over 2000ms:
   - Expected: no match.

3. Two events only:
   - Expected: no match.

4. Four events:
   - Expected: one match, then cooldown.

5. Events during cooldown:
   - Expected: ignored.

## Unit tests: direction/delta

1. Volume increases from 0.5 to 0.56:
   - Expected direction `up`.

2. Volume decreases from 0.5 to 0.44:
   - Expected direction `down`.

3. Delta below `0.01`:
   - Expected ignored.

4. Null previous volume:
   - Expected first event records or initializes without false match.

## Unit tests: service behavior

Mock `VolumeManager`.

1. Start with disabled config:
   - Expected status `disabled`, no listener.

2. Start with enabled config:
   - Expected set volume to midpoint and add listener.

3. Library unavailable:
   - Expected status `unsupported`, no crash.

4. Match:
   - Expected `AlertStateMachine.startSOS("volume_pattern")` called once.

5. Stop:
   - Expected listener removed and original volume restored if configured.

## Component tests

1. Hidden panel shows volume trigger status.
2. Enable button calls `setArmed(true)`.
3. Disable button calls `setArmed(false)`.
4. Simulate press button creates debug event.
5. Matched event shows last trigger timestamp.

## Manual tests

1. Install on physical iPhone or Android.
2. Enable volume trigger in hidden panel.
3. Press Volume Up three times quickly.
4. Confirm SOS triggers.
5. Check dashboard reason is `volume_pattern`.
6. Repeat immediately.
7. Confirm cooldown prevents duplicate SOS.
8. Disable trigger.
9. Press volume buttons.
10. Confirm no SOS.

# add acceptance criteria

## Feature-level acceptance criteria

1. `VolumeButtonTrigger.ts` exists.
2. Volume trigger can be enabled/disabled from hidden panel or trigger settings.
3. Trigger listens only when enabled/armed.
4. Three volume changes within configured window trigger SOS.
5. Trigger reason is `volume_pattern`.
6. Cooldown prevents repeated triggers.
7. The service handles unsupported platform/library failures without crashing.
8. Original volume is restored on stop when possible.
9. Debug overlay shows recent volume events.
10. Manual simulate-press fallback exists for demo reliability.
11. Tests cover press-window logic, cooldown, unsupported platform, and SOS call.
12. Physical-device manual test confirms the trigger works or fallback is documented.

## Project-level acceptance criteria for this file

1. The original volume-button trigger intent is preserved.
2. The plan explicitly handles platform limitations.
3. Steps are executable and do not depend on hidden hardware APIs.
4. Risks, tests, and acceptance criteria are complete.
