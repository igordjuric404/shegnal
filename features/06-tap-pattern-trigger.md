# Feature 6: Haptic/Tap-Pattern Trigger

## Existing Solution Fit

Use accelerometer, not haptics. Expo Sensors exposes accelerometer readings for React Native/Expo. For simple shake detection, `react-native-shake` exists, but a custom tap pattern is more impressive.

## Custom Implementation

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

## Hackathon Tuning

- Add “Record Pattern” screen.
- Add “Sensitivity” slider.
- Add trigger debug overlay showing detected taps.
- Arm only while app is foreground or “walk started.”

## Files

```text
apps/mobile/src/safety/triggers/TapPatternTrigger.ts
apps/mobile/src/safety/ui/TriggerSettingsScreen.tsx
apps/mobile/src/safety/triggers/TriggerDebugOverlay.tsx
```

## Acceptance Criteria

- User records custom tap pattern.
- Trigger works through pocket/clothing in demo.
- False positives reduced by requiring full sequence.
