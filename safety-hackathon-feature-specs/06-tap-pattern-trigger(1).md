# Feature 6: Haptic/Tap-Pattern Trigger

# Executive Summary

This file expands the haptic/tap-pattern trigger plan into an implementation-ready blueprint.

The original intent is preserved: the user should be able to record a discreet tap pattern, such as three quick taps followed by three slow taps, and use that pattern to trigger a distress signal while the phone is in a pocket or through clothing. The existing plan correctly clarifies that this is not haptic input; it is accelerometer-based tap/knock pattern recognition. This expanded specification defines the accelerometer sampling pipeline, pattern recording, peak detection, interval matching, sensitivity settings, false-positive controls, UI, state integration, tests, and acceptance criteria.

Primary implementation goal:

```text
User records tap pattern
  -> app stores normalized intervals and peak settings
  -> when armed, accelerometer listener detects tap peaks
  -> observed interval sequence is matched to stored pattern
  -> confidence above threshold triggers AlertStateMachine.startSOS("tap_pattern")
```

Hackathon priority: make the trigger reliable during a foreground/armed demo. Do not promise all-day locked-phone detection.

# Global Dependencies

## Required project dependencies

- React Native / Expo mobile app.
- Feature 4 hidden safety panel for trigger settings.
- Shared `AlertStateMachine`.
- Local persistence from Feature 1 or simple SecureStore/SQLite.
- Optional haptic feedback for confirmation.

## Mobile packages

```bash
yarn add expo-sensors expo-haptics expo-secure-store
```

Optional:

```bash
yarn add react-native-uuid
```

## Documentation references

- Expo Accelerometer: https://docs.expo.dev/versions/latest/sdk/accelerometer/
- Expo Sensors: https://docs.expo.dev/versions/latest/sdk/sensors/

## Required native configuration

iOS may require motion usage description if using device motion APIs. For accelerometer via Expo Sensors, add a generic motion description if needed:

```json
{
  "ios": {
    "infoPlist": {
      "NSMotionUsageDescription": "Used to detect your configured safety tap pattern while a walk is active."
    }
  }
}
```

## Assumptions

1. Tap detection is active only when the app is foregrounded, walk mode is active, or hidden panel explicitly arms the trigger.
2. The trigger should call SOS, not warning.
3. Demo will use a physical device, because simulator accelerometer behavior is limited.
4. Trigger false positives must be reduced with arming state, cooldown, and full-sequence matching.

### Expanded Implementation Plan

## 1. Define trigger types and configuration

Create:

```text
apps/mobile/src/safety/triggers/tapPattern.types.ts
```

Types:

```ts
export type TapPatternStatus =
  | "disabled"
  | "recording"
  | "armed"
  | "matched"
  | "cooldown"
  | "error";

export type TapPatternConfig = {
  id: string;
  name: string;
  intervalsMs: number[];
  peakMagnitudes: number[];
  toleranceRatio: number;
  minPeakMagnitude: number;
  maxPatternDurationMs: number;
  requiredConfidence: number;
  sampleRateMs: number;
  cooldownMs: number;
  createdAt: string;
  updatedAt: string;
};

export type DetectedTap = {
  atMs: number;
  magnitude: number;
  rawMagnitude: number;
};

export type TapPatternMatchResult = {
  matched: boolean;
  confidence: number;
  observedIntervalsMs: number[];
  expectedIntervalsMs: number[];
  reason: string;
};
```

Default config:

```ts
export const DEFAULT_TAP_PATTERN_CONFIG: Omit<TapPatternConfig, "id" | "name" | "intervalsMs" | "peakMagnitudes" | "createdAt" | "updatedAt"> = {
  toleranceRatio: 0.35,
  minPeakMagnitude: 1.8,
  maxPatternDurationMs: 8000,
  requiredConfidence: 0.78,
  sampleRateMs: 20,
  cooldownMs: 10000,
};
```

Important clarification:

- Accelerometer values can differ by device and orientation.
- Treat thresholds as demo-tunable, not universal.

## 2. Add persistence for tap pattern config

Use SQLite or SecureStore.

Preferred file:

```text
apps/mobile/src/safety/triggers/TapPatternConfigStore.ts
```

Methods:

```ts
export async function saveTapPatternConfig(config: TapPatternConfig): Promise<void>;
export async function loadTapPatternConfig(): Promise<TapPatternConfig | null>;
export async function clearTapPatternConfig(): Promise<void>;
```

Storage rules:

1. Store only pattern intervals and thresholds, not raw accelerometer streams.
2. If no pattern exists, trigger status is `disabled`.
3. If config is malformed, ignore it and require re-recording.
4. Keep a demo default pattern optional:
   - quick quick quick pause slow slow slow.

## 3. Implement accelerometer data normalization

Create:

```text
apps/mobile/src/safety/triggers/TapSignalProcessor.ts
```

Functions:

```ts
export function computeMagnitude(sample: { x: number; y: number; z: number }): number {
  return Math.sqrt(sample.x * sample.x + sample.y * sample.y + sample.z * sample.z);
}

export function removeGravityApproximation(magnitude: number): number {
  return Math.abs(magnitude - 1);
}

export function isTapPeak(input: {
  magnitude: number;
  previousMagnitude: number;
  minPeakMagnitude: number;
  minGapMs: number;
  nowMs: number;
  lastPeakAtMs?: number;
}): boolean;
```

Peak detection rules:

1. Compute magnitude as `sqrt(x*x + y*y + z*z)`.
2. Approximate acceleration spike as `abs(magnitude - 1)`.
3. A tap peak occurs when spike exceeds `minPeakMagnitude`.
4. Ignore peaks closer than 120ms apart to avoid double-counting one knock.
5. Ignore tiny repeated vibration noise.
6. Keep a rolling buffer of latest samples only for debug overlay.

## 4. Implement pattern recording

Create:

```text
apps/mobile/src/safety/triggers/TapPatternTrigger.ts
apps/mobile/src/safety/ui/TapPatternRecorder.tsx
```

Recording workflow:

```text
Open Trigger Settings
  -> Tap "Record Pattern"
  -> 3 second countdown
  -> app listens for accelerometer peaks
  -> user taps pattern
  -> app displays detected taps and intervals
  -> user taps Save
  -> config is persisted
```

Recording steps in `TapPatternTrigger`:

1. Set status `recording`.
2. Clear previous detected taps.
3. Set accelerometer update interval to `sampleRateMs`.
4. Start listener.
5. For each sample:
   - compute magnitude,
   - detect peaks,
   - append `DetectedTap`.
6. Stop recording when:
   - user taps stop,
   - max duration is reached,
   - at least 6 taps detected and 2 seconds of silence passes.
7. Convert detected taps to intervals:
   - If taps are `[t0,t1,t2,t3]`, intervals are `[t1-t0,t2-t1,t3-t2]`.
8. Require at least 3 taps to save.
9. Save config with observed intervals and peak magnitudes.
10. Restore trigger status to `armed` if user enables it.

UI requirements:

1. Show detected tap count live.
2. Show interval list in milliseconds.
3. Show sensitivity slider:
   - lower sensitivity = higher `minPeakMagnitude`.
   - higher sensitivity = lower `minPeakMagnitude`.
4. Show "Test Pattern" button.
5. Show "Save Pattern" only when enough taps are detected.
6. Show "Try again" button.

## 5. Implement pattern matching

Create:

```text
apps/mobile/src/safety/triggers/tapPatternMatching.ts
```

Simple interval matching:

```ts
export function matchesPattern(
  observed: number[],
  expected: number[],
  toleranceRatio = 0.35
): boolean {
  if (observed.length !== expected.length) return false;

  return observed.every((value, i) => {
    const expectedValue = expected[i];
    const delta = Math.abs(value - expectedValue);
    return delta <= expectedValue * toleranceRatio;
  });
}
```

Expanded confidence scoring:

```ts
export function scorePatternMatch(
  observed: number[],
  expected: number[],
  toleranceRatio: number
): TapPatternMatchResult {
  if (observed.length !== expected.length) {
    return {
      matched: false,
      confidence: 0,
      observedIntervalsMs: observed,
      expectedIntervalsMs: expected,
      reason: "Observed interval count does not match expected pattern.",
    };
  }

  const intervalScores = observed.map((value, index) => {
    const expectedValue = expected[index];
    const deltaRatio = Math.abs(value - expectedValue) / Math.max(expectedValue, 1);
    return Math.max(0, 1 - deltaRatio / toleranceRatio);
  });

  const confidence =
    intervalScores.reduce((sum, value) => sum + value, 0) / intervalScores.length;

  return {
    matched: confidence >= 0.78,
    confidence,
    observedIntervalsMs: observed,
    expectedIntervalsMs: expected,
    reason: confidence >= 0.78 ? "Pattern matched." : "Pattern confidence below threshold.",
  };
}
```

Optional dynamic-time-warping path:

1. Add only if simple interval matching is unreliable.
2. Use DTW to tolerate extra/missing taps.
3. For hackathon, simple exact-count interval matching is acceptable and easier to debug.

## 6. Implement armed detection mode

`TapPatternTrigger` interface:

```ts
export class TapPatternTrigger {
  async start(): Promise<void>;
  async stop(): Promise<void>;
  async startRecording(): Promise<void>;
  async stopRecording(save: boolean): Promise<TapPatternConfig | null>;
  async setArmed(armed: boolean): Promise<void>;
  getStatus(): TapPatternStatus;
}
```

Detection mode steps:

1. Load saved config.
2. If no config exists, status `disabled`.
3. Set status `armed`.
4. Start accelerometer listener.
5. Maintain rolling list of detected taps within `maxPatternDurationMs`.
6. After each new tap:
   - convert recent taps to intervals,
   - if recent tap count matches expected tap count, score pattern,
   - if matched with required confidence, trigger SOS.
7. On match:
   - set status `matched`.
   - call `AlertStateMachine.startSOS("tap_pattern")`.
   - trigger haptic confirmation.
   - enter cooldown for `cooldownMs`.
8. During cooldown:
   - ignore tap peaks.
9. After cooldown:
   - return to `armed` if still enabled.

Expected tap count:

```ts
const expectedTapCount = config.intervalsMs.length + 1;
```

## 7. Add debug overlay

Create:

```text
apps/mobile/src/safety/triggers/TriggerDebugOverlay.tsx
```

Show only in demo/hidden panel.

Fields:

```text
Tap trigger: armed / recording / cooldown
Detected taps: 0..N
Last peak magnitude: 2.3
Observed intervals: 180, 210, 900, 1100
Match confidence: 0.84
Last trigger: 18:03:21
```

Actions:

1. Arm/disarm.
2. Record new pattern.
3. Test pattern.
4. Clear pattern.
5. Adjust sensitivity.

## 8. Integrate with trigger settings

Update:

```text
apps/mobile/src/safety/ui/TriggerSettingsScreen.tsx
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
```

Trigger settings card:

```text
Tap Pattern
Status: Armed
Pattern: 6 taps / 5 intervals
Sensitivity: Medium
[Record Pattern]
[Test Pattern]
[Arm/Disarm]
```

Behavior:

1. Hidden panel can arm/disarm trigger.
2. Walk Companion "Start Walk" can automatically arm it if configured.
3. Stop Walk can disarm it to save battery.
4. SOS active state should stop detection or keep it in cooldown to prevent repeated SOS.

## 9. Add false-positive controls

Required controls:

1. Trigger only when:
   - app is foregrounded, or
   - walk mode is active, or
   - hidden panel explicitly armed.
2. Require complete sequence.
3. Require matching interval count.
4. Apply cooldown after match.
5. Ignore peaks while phone is likely moving constantly:
   - optional: if too many peaks detected in short window, enter "noisy environment" suppression.
6. Do not trigger if pattern confidence below threshold.
7. Show confidence in debug overlay so thresholds can be tuned.

### Dependencies and Interactions

## Files created or changed

```text
apps/mobile/src/safety/triggers/tapPattern.types.ts
apps/mobile/src/safety/triggers/TapPatternTrigger.ts
apps/mobile/src/safety/triggers/TapPatternConfigStore.ts
apps/mobile/src/safety/triggers/TapSignalProcessor.ts
apps/mobile/src/safety/triggers/tapPatternMatching.ts
apps/mobile/src/safety/triggers/TriggerDebugOverlay.tsx
apps/mobile/src/safety/ui/TapPatternRecorder.tsx
apps/mobile/src/safety/ui/TriggerSettingsScreen.tsx
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
```

## Feature interactions

- Calls `AlertStateMachine.startSOS("tap_pattern")`.
- Hidden panel shows status and settings.
- Start Walk can arm the trigger.
- Stop Walk can disarm the trigger.
- Feature 12 audio starts automatically through SOS flow after trigger.
- Feature 11 delivery receives SOS reason `tap_pattern`.

### Edge Cases and Risks

1. Accelerometer readings vary by device model.
2. Taps through thick clothing may be too weak.
3. Walking/running can create false peaks.
4. Phone in a bag can produce accidental taps.
5. Vehicle vibration can create repeated peaks.
6. App background/locked detection may not work reliably.
7. Too high sensitivity causes false positives.
8. Too low sensitivity misses real taps.
9. Recording pattern with inconsistent intervals makes matching hard.
10. Expo Go/simulator cannot reliably test physical sensor behavior.

Mitigations:

1. Use armed mode only.
2. Include sensitivity slider.
3. Include debug overlay.
4. Use cooldown.
5. Require full pattern, not just count.
6. Use physical device for demo.

# Implementation Order

1. Add tap pattern types.
2. Add config store.
3. Implement signal magnitude and peak detection utilities.
4. Add unit tests for utilities.
5. Implement recorder UI.
6. Implement pattern persistence.
7. Implement simple interval matching.
8. Implement armed accelerometer listener.
9. Wire match to `AlertStateMachine.startSOS("tap_pattern")`.
10. Add debug overlay.
11. Add hidden panel/settings integration.
12. Tune thresholds on physical device.
13. Add manual demo checklist.

# add tests

## Unit tests: signal processing

1. Magnitude:
   - Input: `{ x: 1, y: 0, z: 0 }`.
   - Expected: `1`.

2. Magnitude:
   - Input: `{ x: 0, y: 0, z: 1 }`.
   - Expected: `1`.

3. Gravity approximation:
   - Input: magnitude `1`.
   - Expected spike `0`.

4. Peak above threshold:
   - Input: spike > minPeakMagnitude.
   - Expected: peak true.

5. Peak below threshold:
   - Expected: peak false.

6. Min gap suppression:
   - Two peaks 50ms apart.
   - Expected: second ignored.

## Unit tests: pattern matching

1. Exact match:
   - observed `[200, 200, 1000, 1000, 1000]`
   - expected same.
   - Expected matched true.

2. Within tolerance:
   - observed `[220, 180, 900, 1100, 1050]`
   - tolerance `0.35`.
   - Expected matched true.

3. Outside tolerance:
   - observed `[500, 200, 1000, 1000, 1000]`.
   - Expected matched false.

4. Wrong interval count:
   - observed length 4, expected length 5.
   - Expected matched false.

5. Confidence scoring:
   - Expected confidence between 0 and 1.

## Unit tests: trigger class

Use mocked Accelerometer and AlertStateMachine.

1. No saved pattern:
   - `start()`.
   - Expected status `disabled`.

2. Saved pattern:
   - `start()`.
   - Expected accelerometer listener added and status `armed`.

3. Matching synthetic taps:
   - Feed samples producing expected peaks.
   - Expected `startSOS("tap_pattern")` called once.

4. Non-matching synthetic taps:
   - Expected no SOS.

5. Cooldown:
   - Match pattern twice within cooldown.
   - Expected SOS called once.

6. Stop:
   - Expected accelerometer subscription removed.

## Component tests

1. Recorder shows tap count.
2. Save button disabled until minimum taps detected.
3. Sensitivity slider updates threshold.
4. Debug overlay shows confidence and intervals.
5. Arm/disarm button calls trigger methods.

## Manual tests

1. Install on physical device.
2. Open hidden panel.
3. Record pattern: three quick taps, pause, three slower taps.
4. Save pattern.
5. Arm trigger.
6. Put phone in pocket/thin clothing.
7. Perform pattern.
8. Confirm SOS triggers and dashboard reason is `tap_pattern`.
9. Try random walking/shaking.
10. Confirm no SOS from casual movement.

# add acceptance criteria

## Feature-level acceptance criteria

1. `TapPatternTrigger.ts` exists.
2. User can record a tap pattern from the trigger settings UI.
3. Recorded pattern stores intervals and peak magnitudes.
4. Pattern config persists across app restart.
5. User can arm and disarm tap trigger.
6. Accelerometer listener starts only when recording or armed.
7. Magnitude is computed from x/y/z acceleration.
8. Peak detection ignores peaks too close together.
9. Matching uses stored intervals and tolerance.
10. Full sequence is required before triggering.
11. Matched pattern calls `AlertStateMachine.startSOS("tap_pattern")`.
12. Trigger enters cooldown after match.
13. Debug overlay shows detected taps, intervals, and confidence.
14. Sensitivity can be adjusted.
15. False positives are reduced by armed mode, full-sequence matching, and cooldown.
16. Tests cover signal processing, matching, trigger state, and UI controls.
17. Manual physical-device test confirms demo trigger works through pocket/clothing.

## Project-level acceptance criteria for this file

1. The original tap-pattern trigger intent is preserved.
2. The plan clarifies haptic vs accelerometer input.
3. Implementation tasks are broken down into service, processing, UI, persistence, and tests.
4. Risks and platform limitations are documented.
