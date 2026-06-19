# Feature 4: Secret/Disguised Everyday App

# Executive Summary

This file expands the disguised everyday app plan into an implementation-ready blueprint.

The original intent is preserved: the app should look like a normal everyday app at first glance while hiding the safety control surface behind a discreet interaction. The selected hackathon direction is "Walk Companion" rather than a Compass-only app because it naturally justifies location, route history, motion sensors, Apple Watch integration, check-ins, and walking-safety status. The visible UI should be ordinary and useful enough for the demo, while the hidden safety panel provides access to safe contacts, triggers, warning/SOS tests, anomaly demo, mesh status, and audio status.

This specification does not replace the plan with a new product. It keeps the Walk Companion decision and expands it into navigation structure, screen components, hidden gesture detection, PIN handling, demo access, state management, edge cases, tests, and acceptance criteria.

Primary implementation goal:

```text
App opens as Walk Companion
  -> user sees normal walking UI
  -> hidden gesture opens PIN modal
  -> valid PIN opens HiddenSafetyPanel
  -> safety panel can trigger warning/SOS and access demo controls
```

Hackathon priority: create a convincing facade and reliable hidden access. Do not overbuild a full fitness app.

# Global Dependencies

## Project dependencies

- React Native / Expo mobile app.
- Existing navigation system, likely React Navigation or Expo Router.
- Feature 1 sparse location status.
- Feature 2 route anomaly demo controls.
- Feature 3 location request/audit status optional.
- Feature 6-9 triggers status optional.
- Feature 10 mesh status optional.
- Feature 12 audio status optional.
- Shared `AlertStateMachine` to trigger warning/SOS.

## Mobile packages

Likely already present:

```bash
yarn add react-native-safe-area-context
```

Optional:

```bash
yarn add expo-sensors expo-haptics
```

If weather card needs live data, avoid external weather API for hackathon unless already available. Use a static/fake weather card or device location plus hardcoded demo temperature.

## Required configuration

Mobile demo config:

```ts
export const HACKATHON_DEMO = {
  enableHiddenPanel: true,
  hiddenTitleTapCount: 7,
  hiddenLongPressMs: 3000,
  demoPin: "0000",
  enableDuressPin: true,
  duressPin: "1111",
};
```

## Assumptions

1. The app does not need to be app-store-ready for the hackathon.
2. The facade should not block access for the demo.
3. The hidden safety panel is meant for the user's own use, not remote control.
4. The mobile app has a central safety store or event bus.

### Expanded Implementation Plan

## 1. Define navigation and screen structure

Create or update:

```text
apps/mobile/src/safety/ui/WalkCompanionHome.tsx
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
apps/mobile/src/safety/ui/SafetyPinModal.tsx
apps/mobile/src/safety/ui/DemoControlPanel.tsx
apps/mobile/src/safety/triggers/HiddenGestureTrigger.ts
```

Recommended screen hierarchy:

```text
RootNavigator
  -> WalkCompanionHome
       -> SafetyPinModal
       -> HiddenSafetyPanel modal/sheet
            -> Safe contacts section
            -> Trigger settings section
            -> Demo controls section
            -> Location/debug section
            -> Mesh status section
            -> Audio status section
```

If the project uses Expo Router:

```text
app/index.tsx -> WalkCompanionHome
app/(safety)/hidden-panel.tsx -> HiddenSafetyPanel
```

If the project uses React Navigation:

```ts
<Stack.Screen name="WalkCompanionHome" component={WalkCompanionHome} />
<Stack.Screen
  name="HiddenSafetyPanel"
  component={HiddenSafetyPanel}
  options={{ presentation: "modal", headerShown: false }}
/>
```

## 2. Build visible Walk Companion UI

`WalkCompanionHome.tsx` should render ordinary walking content:

```text
Header:
  - title "Walk Companion"
  - small current status: Ready / Walk Active / Paused

Main card:
  - "Today's Walk"
  - distance walked
  - duration
  - sparse location mode status

Map preview:
  - current/last known location marker if permission granted
  - fallback placeholder if no location

Compass/weather row:
  - compass heading placeholder or real magnetometer value
  - weather placeholder: "Clear, 22 C" or demo-configurable text

Route notes:
  - small text area or list: "Evening walk route", "Commute route"
  - can be static for hackathon

Primary actions:
  - Start Walk
  - Pause/Stop Walk
  - Check In
```

Implementation steps:

1. Create a single screen component with clearly separated subcomponents:
   - `WalkHeader`.
   - `TodayWalkCard`.
   - `MapPreviewCard`.
   - `CompassWeatherCard`.
   - `RouteNotesCard`.
   - `WalkActions`.
2. Read state from existing safety/location store:
   - current mode,
   - last captured location,
   - last upload time,
   - queued point count.
3. If state store is not available, create a lightweight `useSafetyDemoState()` hook.
4. Use `Start Walk` to call `LocationBeaconService.start("demo_fast")` in demo mode or `start("sparse_normal")` otherwise.
5. Use `Stop Walk` to call `LocationBeaconService.stop("user_stop")`.
6. Use `Check In` to send a non-SOS status event if implemented, otherwise show a local toast/haptic confirmation.
7. Keep UI visually ordinary. Avoid showing "SOS" on the default screen unless hidden panel is open.

## 3. Implement hidden gesture trigger

Create:

```text
apps/mobile/src/safety/triggers/HiddenGestureTrigger.ts
```

Responsibilities:

1. Count taps on app title.
2. Detect long press on compass needle/compass card.
3. Reset tap count after timeout.
4. Open PIN modal when gesture completes.
5. Provide callbacks rather than importing navigation directly if possible.

Interface:

```ts
export type HiddenGestureConfig = {
  titleTapCount: number;
  tapWindowMs: number;
  longPressMs: number;
};

export class HiddenGestureTrigger {
  constructor(config: HiddenGestureConfig, onUnlockRequested: () => void);
  recordTitleTap(): void;
  handleLongPress(): void;
  reset(): void;
}
```

Implementation detail for React components:

```ts
const [titleTapCount, setTitleTapCount] = useState(0);
const lastTapAtRef = useRef<number | null>(null);

function onTitlePress() {
  const now = Date.now();

  if (!lastTapAtRef.current || now - lastTapAtRef.current > 2500) {
    setTitleTapCount(1);
  } else {
    setTitleTapCount((count) => count + 1);
  }

  lastTapAtRef.current = now;
}
```

When count reaches 7:

1. Reset count.
2. Trigger subtle haptic if available.
3. Open `SafetyPinModal`.

Long press:

1. Wrap compass card with `Pressable`.
2. Use `onLongPress`.
3. Set `delayLongPress={3000}`.
4. Open `SafetyPinModal`.

## 4. Implement PIN modal

Create:

```text
apps/mobile/src/safety/ui/SafetyPinModal.tsx
apps/mobile/src/safety/security/safetyPin.ts
```

PIN behavior:

1. Demo PIN defaults to `0000`.
2. Duress PIN defaults to `1111` if enabled.
3. Wrong PIN:
   - show generic error,
   - clear input,
   - increment failure count.
4. After 5 wrong attempts:
   - close modal for 30 seconds,
   - record local debug event.
5. Correct PIN:
   - open `HiddenSafetyPanel`.
6. Duress PIN:
   - close modal or show harmless route notes view,
   - trigger warning or SOS depending on demo config,
   - do not reveal hidden panel.

PIN storage:

1. For hackathon, demo PIN can be hardcoded in config.
2. If configurable, store hash or encrypted value using SecureStore.
3. Do not store plaintext user PIN in normal AsyncStorage.

API:

```ts
export type PinResult = "valid" | "duress" | "invalid";

export async function verifySafetyPin(pin: string): Promise<PinResult>;
```

## 5. Build hidden safety panel

`HiddenSafetyPanel.tsx` sections:

```text
Header:
  - "Safety Controls"
  - status badge: Normal / Warning / SOS Active
  - close button

Emergency actions:
  - Send Warning
  - Send SOS
  - Cancel SOS if active
  - Resolve SOS if active

Safe contacts:
  - list contacts
  - add/edit contact if implemented
  - delivery channel status

Triggers:
  - Tap pattern: armed/unarmed
  - Volume button: armed/unarmed
  - Voice phrase: armed/unarmed
  - Watch: connected/simulator
  - Action shortcut: configured/not configured

Demo controls:
  - Seed anomaly route
  - Simulate normal route
  - Simulate deviation
  - Simulate incoming location request
  - Simulate mesh relay
  - Start/stop audio stream

Location/debug:
  - current mode
  - last captured location
  - queued location count
  - network simulation mode

Mesh status:
  - transport selected
  - peers count
  - last envelope

Audio status:
  - idle / streaming / recording fallback
  - queued chunks
```

Implementation steps:

1. Use scrollable layout.
2. Keep each feature section behind a small card.
3. Each card should work even if the underlying feature service is not implemented:
   - show "not configured" instead of crashing.
4. `Send Warning` calls:

```ts
AlertStateMachine.sendWarning("manual_hidden_ui", 0.5)
```

5. `Send SOS` calls:

```ts
AlertStateMachine.startSOS("manual_hidden_ui")
```

6. Use confirmation/cancel countdown if Feature SOS state machine supports it.
7. Use haptic feedback after warning/SOS action.
8. Display last action result.

## 6. Implement state store integration

Create or update:

```text
apps/mobile/src/safety/state/safetyStore.ts
```

Minimum store shape:

```ts
type SafetyStore = {
  isHiddenPanelOpen: boolean;
  alertStatus: "idle" | "warning_sent" | "sos_countdown" | "sos_active" | "resolved";
  locationMode: LocationMode;
  lastLocationPoint?: LocationPoint;
  queuedLocationCount: number;
  meshStatus?: string;
  audioStatus?: string;
  triggerStatuses: Record<string, "armed" | "disabled" | "error" | "unknown">;
};
```

Required actions:

```ts
openHiddenPanel()
closeHiddenPanel()
setAlertStatus(status)
setLocationMode(mode)
setLastLocationPoint(point)
setQueuedLocationCount(count)
setTriggerStatus(trigger, status)
```

Use Zustand, Redux, React Context, or existing project store. If no state library exists, use React Context for hackathon.

## 7. Add demo-safe visual polish

Implement:

1. Ordinary app icon/name can remain project default, but UI title should be "Walk Companion".
2. No large emergency red UI on first screen.
3. Normal color palette on main screen.
4. Hidden panel can use warning colors because it is intentionally safety UI.
5. Add placeholder "compass heading" if sensor integration not ready:
   - `NE 42 deg`.
6. Add "Battery-friendly sparse mode" copy to visible UI.
7. Add map preview if Mapbox exists; otherwise use a placeholder card with last known coordinates.

## 8. Add accessibility and reliability basics

1. Add `accessibilityLabel` to hidden but clickable title:
   - Keep it generic: "Walk Companion title".
2. Ensure hidden gesture does not interfere with normal scrolling.
3. Make PIN modal keyboard-friendly.
4. Prevent hidden panel opening multiple times.
5. Close hidden panel safely if app state changes.
6. Keep SOS button large enough for demo operator.

### Dependencies and Interactions

## Files created or changed

Mobile:

```text
apps/mobile/src/safety/ui/WalkCompanionHome.tsx
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
apps/mobile/src/safety/ui/SafetyPinModal.tsx
apps/mobile/src/safety/ui/DemoControlPanel.tsx
apps/mobile/src/safety/triggers/HiddenGestureTrigger.ts
apps/mobile/src/safety/security/safetyPin.ts
apps/mobile/src/safety/state/safetyStore.ts
```

## Feature interactions

- Feature 1 location status appears on visible and hidden UI.
- Feature 2 anomaly demo controls live in hidden panel.
- Feature 3 simulated location request can be triggered from hidden panel.
- Feature 6 tap-pattern config screen linked from hidden panel.
- Feature 7 App Shortcut status linked from hidden panel.
- Feature 8 volume trigger status linked from hidden panel.
- Feature 9 voice phrase status linked from hidden panel.
- Feature 10 mesh status/control shown in hidden panel.
- Feature 11 delivery channel matrix may be summarized.
- Feature 12/13 audio state shown in hidden panel.
- Alert state machine is the common action surface.

### Edge Cases and Risks

1. User accidentally taps title seven times while using the app.
2. Hidden panel opens during demo before PIN is entered because state is not reset.
3. Wrong PIN lockout blocks the presenter during demo.
4. Duress PIN triggers real delivery channels unintentionally.
5. Missing feature modules cause hidden panel render crashes.
6. Main UI looks too safety-specific and fails the "everyday app" demo.
7. Main UI looks fake/empty and judges do not believe the disguise.
8. Hiding too much can make the app hard to demo.
9. Sensor/weather/map dependencies may fail; use placeholders where needed.
10. Navigation modal stack can get stuck if PIN modal and hidden panel open simultaneously.

Mitigations:

1. Add a demo reset button.
2. Use feature availability guards.
3. Keep the demo PIN documented in runbook.
4. Use "demo mode" toggle before triggering external channels.
5. Ensure every panel section can render with mock data.

# Implementation Order

1. Create `WalkCompanionHome.tsx` with static visible UI.
2. Connect Start/Stop Walk to Feature 1 if available.
3. Implement hidden title tap gesture.
4. Implement long-press compass gesture.
5. Implement `SafetyPinModal`.
6. Implement `verifySafetyPin()`.
7. Implement `HiddenSafetyPanel` with static cards.
8. Wire `Send Warning` and `Send SOS` to `AlertStateMachine`.
9. Add feature status cards with safe fallbacks.
10. Add demo control buttons.
11. Add duress PIN behavior.
12. Add accessibility labels and manual polish.
13. Add tests.

# add tests

## Unit tests: hidden gesture

1. Title tap count:
   - Input: 7 taps within 2500ms.
   - Expected: unlock callback called once.

2. Tap timeout:
   - Input: 3 taps, wait longer than timeout, 4 taps.
   - Expected: unlock callback not called.

3. More than 7 taps:
   - Input: 8 rapid taps.
   - Expected: unlock callback called once and count reset.

4. Long press:
   - Input: `handleLongPress()`.
   - Expected: unlock callback called once.

5. Reset:
   - Input: 5 taps then reset.
   - Expected: next 2 taps do not unlock.

## Unit tests: PIN verification

1. Demo PIN `0000`:
   - Expected: `valid`.

2. Duress PIN `1111`:
   - Expected: `duress`.

3. Wrong PIN:
   - Expected: `invalid`.

4. Empty PIN:
   - Expected: `invalid`.

5. Too long PIN:
   - Expected: rejected or truncated according to UI rule.

## Component tests

1. `WalkCompanionHome` renders:
   - title,
   - Today's Walk card,
   - Start Walk button,
   - route notes,
   - location mode card.

2. Start Walk button calls location service.

3. Hidden panel does not render by default.

4. Correct PIN opens hidden panel.

5. Wrong PIN keeps hidden panel closed.

6. Hidden panel `Send Warning` calls `AlertStateMachine.sendWarning("manual_hidden_ui")`.

7. Hidden panel `Send SOS` calls `AlertStateMachine.startSOS("manual_hidden_ui")`.

8. Feature card with missing service renders "not configured" instead of throwing.

## Manual tests

1. Open app.
2. Confirm it appears as a Walk Companion app.
3. Tap title seven times.
4. Enter wrong PIN.
5. Confirm hidden panel remains closed.
6. Tap title seven times again.
7. Enter `0000`.
8. Confirm hidden panel opens.
9. Long press compass card.
10. Confirm PIN modal opens.
11. Trigger warning from hidden panel.
12. Confirm dashboard receives warning.
13. Trigger SOS from hidden panel.
14. Confirm dashboard receives SOS.

# add acceptance criteria

## Feature-level acceptance criteria

1. `WalkCompanionHome.tsx` exists and is the visible default screen.
2. The visible app shows ordinary walking UI, not an obvious emergency-only UI.
3. The visible UI includes Today's Walk, map/preview, compass/weather, route notes, and sparse location status.
4. Hidden title tap gesture opens PIN modal after configured tap count.
5. Compass/card long press opens PIN modal after configured long press duration.
6. Correct PIN opens `HiddenSafetyPanel`.
7. Wrong PIN does not open `HiddenSafetyPanel`.
8. Duress PIN behavior is implemented or explicitly disabled in config.
9. Hidden panel includes actions for warning and SOS.
10. Hidden panel warning calls the shared alert state machine.
11. Hidden panel SOS calls the shared alert state machine.
12. Hidden panel includes status areas for triggers, mesh, location, anomaly demo, and audio.
13. Missing optional feature modules fail gracefully in UI.
14. Demo operator can access the hidden panel reliably.
15. Tests cover hidden gestures, PIN behavior, and emergency button wiring.

## Project-level acceptance criteria for this file

1. The original Walk Companion disguise decision is preserved.
2. The plan is expanded into concrete UI, navigation, gesture, PIN, and panel tasks.
3. Risks, dependencies, tests, and acceptance criteria are explicit.
4. The future implementation agent can build the feature without needing further product interpretation.
