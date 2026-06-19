# Feature 5: Smartwatch Integration, Starting With Apple Watch

# Executive Summary

This file expands the smartwatch integration plan into an implementation-ready blueprint.

The original intent is preserved: implement smartwatch integration starting with Apple Watch, where a user can trigger SOS or safety check-ins from the watch. The existing plan correctly states that React Native cannot directly build the Watch UI; the practical approach is a native SwiftUI/watchOS target communicating with the iPhone app through WatchConnectivity. This expanded plan defines the watch target setup, message schema, WatchConnectivity manager, React Native bridge, fallback simulator, state handling, build assumptions, tests, and acceptance criteria.

Primary implementation goal:

```text
Apple Watch SwiftUI app
  -> user taps SOS / Check In / Start Walk
  -> watch sends message through WatchConnectivity
  -> iPhone native bridge receives message
  -> React Native WatchTrigger forwards to AlertStateMachine
  -> dashboard shows reason = apple_watch
```

Hackathon priority: implement the simplest reliable button-to-SOS path. If actual watch hardware is unavailable, provide a Watch Simulator panel that sends identical events into the same trigger path.

# Global Dependencies

## Required project dependencies

- React Native / Expo mobile app.
- iOS native project generated through Expo prebuild or existing bare React Native iOS project.
- Xcode on macOS for watchOS target.
- Apple Developer account may be required for physical device testing.
- Feature 3/4 hidden panel or demo panel to show watch status.
- Shared `AlertStateMachine`.

## Optional libraries/plugins

Option A: Native Xcode target manually.

Option B: Expo Apple Targets plugin:

```bash
yarn add expo-apple-targets
```

Reference:
- Expo Apple Targets: https://github.com/EvanBacon/expo-apple-targets

Option C: React Native WatchConnectivity wrapper:

```bash
yarn add react-native-watch-connectivity
```

Reference:
- `react-native-watch-connectivity`: https://github.com/watch-connectivity/react-native-watch-connectivity

The wrapper can help the iOS React Native app communicate with a Watch app, but it does not let React Native render the Watch UI.

## Platform documentation references

- Apple WatchConnectivity: https://developer.apple.com/documentation/watchconnectivity
- Apple sample for transferring data with Watch Connectivity: https://developer.apple.com/documentation/watchconnectivity/transferring-data-with-watch-connectivity

## Required native configuration

1. Watch app bundle ID must be based on iOS app bundle ID:
   - iOS app: `com.yourteam.safewalk`
   - Watch app: `com.yourteam.safewalk.watchkitapp`
   - Watch extension if generated: `com.yourteam.safewalk.watchkitapp.watchkitextension`
2. Enable WatchConnectivity framework in iOS target and Watch target.
3. If using app groups later, add shared app group, but the basic message path does not require App Groups.
4. Physical watch testing requires paired iPhone and compatible provisioning.

## Assumptions

1. Hackathon demo may use Watch simulator.
2. Watch-triggered SOS should behave exactly like other SOS triggers after entering `AlertStateMachine`.
3. Watch should not directly call backend unless iPhone is unavailable and there is time to implement direct network fallback.
4. Watch UI should be minimal and stable.

### Expanded Implementation Plan

## 1. Decide integration path

Implementation agent must choose one path based on repo state.

### Path A: Existing bare iOS project

Use this if `ios/` already exists and the project builds in Xcode.

Steps:

1. Open `ios/<AppName>.xcworkspace`.
2. Add new watchOS App target:
   - File -> New -> Target -> watchOS -> App.
   - Interface: SwiftUI.
   - Language: Swift.
3. Name target `SafeWalkWatch`.
4. Confirm iOS app target embeds the Watch app.
5. Add WatchConnectivity framework to both targets.

### Path B: Expo managed with prebuild

Use this if no `ios/` directory exists.

Steps:

1. Run:

```bash
npx expo prebuild -p ios
```

2. Open generated workspace.
3. Add watchOS target manually or use `expo-apple-targets`.
4. Document prebuild side effects in runbook.

### Path C: No Xcode/hardware time

Implement Watch Simulator fallback first:

```text
apps/mobile/src/safety/triggers/WatchSimulatorPanel.tsx
```

Then add native target only if time remains.

## 2. Define watch message schema

Create shared TypeScript type:

```text
apps/mobile/src/safety/triggers/watch.types.ts
```

Type:

```ts
export type WatchSafetyMessage =
  | {
      type: "SOS";
      reason: "apple_watch";
      createdAt: string;
      watchMessageId: string;
    }
  | {
      type: "CHECK_IN";
      reason: "apple_watch";
      createdAt: string;
      watchMessageId: string;
    }
  | {
      type: "START_WALK";
      reason: "apple_watch";
      createdAt: string;
      watchMessageId: string;
    }
  | {
      type: "CANCEL_SOS";
      reason: "apple_watch";
      createdAt: string;
      watchMessageId: string;
    };
```

Native Swift dictionary schema:

```swift
[
  "type": "SOS",
  "reason": "apple_watch",
  "createdAt": "2026-06-19T18:00:00Z",
  "watchMessageId": UUID().uuidString
]
```

Required rules:

1. Every watch message has `watchMessageId`.
2. iPhone de-duplicates by `watchMessageId`.
3. Message type must be one of known strings.
4. Invalid messages are logged and ignored.
5. Created timestamp is generated on Watch.

## 3. Build Watch SwiftUI app

Create native files under either generated watch target or external target path:

```text
targets/watch/WatchApp.swift
targets/watch/ContentView.swift
targets/watch/WatchConnectivityManager.swift
```

`WatchApp.swift`:

```swift
import SwiftUI

@main
struct SafeWalkWatchApp: App {
    @StateObject private var connectivity = WatchConnectivityManager.shared

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(connectivity)
        }
    }
}
```

`ContentView.swift` layout:

```text
Top:
  "Walk Companion"

Buttons:
  Start Walk
  Check In
  SOS

Footer:
  Connection status: Connected / Not reachable / Queued
```

SwiftUI implementation requirements:

1. `SOS` button must be large and easy to tap.
2. `Check In` button sends non-SOS message.
3. `Start Walk` button sends start-walk message.
4. Long press on main screen can also send SOS if wanted.
5. On successful send:
   - show small confirmation text.
   - trigger watch haptic if available.
6. If iPhone is not reachable:
   - queue message with `transferUserInfo`.
   - show "Queued for phone".
7. Do not block UI while sending.

## 4. Implement WatchConnectivity manager on Watch

`WatchConnectivityManager.swift` responsibilities:

```swift
import WatchConnectivity

final class WatchConnectivityManager: NSObject, ObservableObject, WCSessionDelegate {
    static let shared = WatchConnectivityManager()

    @Published var isReachable: Bool = false
    @Published var lastSendStatus: String = "Idle"

    func activate()
    func sendSafetyMessage(type: String)
}
```

Execution steps:

1. In initializer, check `WCSession.isSupported()`.
2. Set `WCSession.default.delegate = self`.
3. Activate session.
4. Implement required delegate methods.
5. In `sendSafetyMessage(type:)`:
   - build message dictionary.
   - if `session.isReachable`, call `sendMessage`.
   - else call `transferUserInfo` for queued delivery.
6. In `sendMessage` reply handler:
   - update status to "Sent".
7. In error handler:
   - update status to "Queued".
   - fallback to `transferUserInfo`.
8. Use main thread for `@Published` updates.

## 5. Implement iPhone native WatchConnectivity receiver

Add Swift file to iOS app target:

```text
ios/<AppName>/SafetyWatch/PhoneWatchConnectivityManager.swift
```

Responsibilities:

1. Activate WCSession on iPhone app launch.
2. Receive messages from watch.
3. Validate message schema.
4. Store last pending watch event.
5. Notify React Native bridge.

Implementation paths:

### Path A: Native event emitter

Create a React Native native module:

```text
ios/<AppName>/SafetyWatch/WatchSafetyModule.swift
ios/<AppName>/SafetyWatch/WatchSafetyModule.m
```

Expose:

```swift
@objc(WatchSafetyModule)
class WatchSafetyModule: RCTEventEmitter {
    override func supportedEvents() -> [String]! {
        return ["WatchSafetyMessage"]
    }

    @objc func startListening() {
        PhoneWatchConnectivityManager.shared.start()
    }
}
```

When `didReceiveMessage` is called, emit event:

```swift
sendEvent(withName: "WatchSafetyMessage", body: message)
```

### Path B: Polling fallback

If event emitter is too slow:

1. Store latest message in `UserDefaults`.
2. React Native polls every second while app is foreground.
3. `WatchTrigger` reads and clears pending message.

Polling native methods:

```swift
@objc func getPendingWatchMessage(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock)
@objc func clearPendingWatchMessage(_ messageId: String, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock)
```

## 6. Implement React Native `WatchTrigger`

Create:

```text
apps/mobile/src/safety/triggers/WatchTrigger.ts
```

Interface:

```ts
export class WatchTrigger {
  async start(): Promise<void>;
  async stop(): Promise<void>;
  onMessage(message: WatchSafetyMessage): Promise<void>;
  getStatus(): WatchTriggerStatus;
}
```

Behavior:

1. Start native listener or polling.
2. Maintain seen message IDs in memory and optionally SQLite.
3. On message:
   - validate type.
   - ignore duplicate ID.
   - if `SOS`, call `AlertStateMachine.startSOS("apple_watch")`.
   - if `CHECK_IN`, call safe check-in service or show stub.
   - if `START_WALK`, call `LocationBeaconService.start("sparse_normal")` or `"demo_fast"` in demo.
   - if `CANCEL_SOS`, call `AlertStateMachine.cancelSOS(...)` if allowed.
4. Update trigger status in hidden panel:
   - `connected`,
   - `listening`,
   - `simulator`,
   - `error`.

## 7. Implement Watch simulator fallback

Create:

```text
apps/mobile/src/safety/triggers/WatchSimulatorPanel.tsx
```

UI:

```text
Apple Watch Simulator
[Start Walk]
[Check In]
[Trigger Watch SOS]
```

Behavior:

1. Each button constructs a `WatchSafetyMessage`.
2. Calls the same `WatchTrigger.onMessage()` path used by real watch.
3. Dashboard reason must still show `apple_watch`.
4. Add a visible note in demo panel: "Simulator sends same internal message as WatchConnectivity receiver."

## 8. Integrate with hidden safety panel

Update:

```text
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
```

Add card:

```text
Apple Watch
Status: Connected / Simulator / Not configured
Last message: SOS at 18:03
Actions:
  Open Watch Simulator
  Test Watch SOS
```

Acceptance behavior:

1. If native watch module is unavailable, show simulator option.
2. If module throws, catch error and show status `error`.
3. Do not break hidden panel if watch target is not built.

## 9. Dashboard integration

No special dashboard feature is required beyond AlertTimeline, but ensure:

1. SOS alert reason maps `apple_watch` to label `Apple Watch`.
2. Delivery matrix shows normal SOS fanout.
3. Alert detail can show `triggerSource = "apple_watch"`.

### Dependencies and Interactions

## Files created or changed

Native:

```text
targets/watch/WatchApp.swift
targets/watch/ContentView.swift
targets/watch/WatchConnectivityManager.swift
ios/<AppName>/SafetyWatch/PhoneWatchConnectivityManager.swift
ios/<AppName>/SafetyWatch/WatchSafetyModule.swift
ios/<AppName>/SafetyWatch/WatchSafetyModule.m
```

Mobile:

```text
apps/mobile/src/safety/triggers/watch.types.ts
apps/mobile/src/safety/triggers/WatchTrigger.ts
apps/mobile/src/safety/triggers/WatchSimulatorPanel.tsx
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
apps/mobile/src/safety/state/safetyStore.ts
```

Server/web:

```text
apps/server/src/modules/safety/safety.types.ts
apps/web/src/features/safety/components/AlertTimeline.tsx
```

## Feature interactions

- Uses Feature 1 to start sparse walk mode from watch.
- Uses Feature 3/11 if check-in notification is implemented.
- Uses Feature 11 through SOS alert delivery.
- Uses Feature 12 audio because SOS starts audio after alert activation.
- Uses Feature 4 hidden panel for status and simulator controls.

### Edge Cases and Risks

1. No physical Apple Watch available.
2. Watch simulator cannot test all physical reachability behavior.
3. `sendMessage` works only when counterpart app is reachable.
4. `transferUserInfo` delivery can be delayed.
5. React Native bridge may not be initialized when iPhone receives message.
6. Duplicate messages may arrive from retry/fallback.
7. Bundle IDs/provisioning can break build.
8. Expo prebuild can overwrite manual native changes if not documented.
9. Watch app may be installed but not paired/reachable.
10. Swift native module may be incompatible with existing RN version if bridging setup differs.

Mitigations:

1. Implement simulator fallback first.
2. De-duplicate by `watchMessageId`.
3. Store pending native events until JS bridge reads them.
4. Document Xcode target setup in runbook.
5. Keep watch UI minimal.

# Implementation Order

1. Implement `watch.types.ts`.
2. Implement mobile `WatchTrigger` with simulator-only path.
3. Add Watch Simulator panel to hidden panel.
4. Verify simulator triggers SOS and dashboard reason is `apple_watch`.
5. Add native iOS WatchConnectivity receiver module.
6. Add SwiftUI watch target.
7. Wire real watch messages to native receiver.
8. Add queued delivery fallback using `transferUserInfo`.
9. Add status display.
10. Add tests and run manual device/simulator validation.

# add tests

## Unit tests: `WatchTrigger`

1. SOS message:
   - Input: valid `WatchSafetyMessage` with type `SOS`.
   - Expected: calls `AlertStateMachine.startSOS("apple_watch")`.

2. Check-in message:
   - Input: type `CHECK_IN`.
   - Expected: calls check-in service or stub, not SOS.

3. Start walk:
   - Input: type `START_WALK`.
   - Expected: calls `LocationBeaconService.start(...)`.

4. Duplicate message:
   - Input: same `watchMessageId` twice.
   - Expected: action called once.

5. Invalid message:
   - Input: missing type.
   - Expected: ignored and logged.

6. Native module unavailable:
   - Expected: status becomes `simulator` or `not_configured`, no crash.

## Component tests

1. Watch Simulator panel renders three buttons.
2. Tapping "Trigger Watch SOS" calls `WatchTrigger.onMessage()` with type `SOS`.
3. Hidden panel watch card shows status.
4. Watch card shows fallback if native watch is unavailable.

## Native/manual tests

1. Watch simulator:
   - Run iPhone simulator and Watch simulator.
   - Tap SOS on watch.
   - Expected: iPhone receives event.

2. Physical watch if available:
   - Install app on iPhone and Watch.
   - Open both apps.
   - Tap Start Walk.
   - Expected: phone starts walk mode.
   - Tap SOS.
   - Expected: phone starts SOS.

3. Unreachable iPhone:
   - Put phone app backgrounded or unreachable if possible.
   - Tap watch Check In.
   - Expected: watch queues or shows not reachable.

4. Duplicate delivery:
   - Trigger retry.
   - Expected: phone handles only once.

## Integration tests

1. Watch SOS -> Alert API:
   - Mock `WatchTrigger`.
   - Expected server receives SOS with reason `apple_watch`.

2. Watch SOS -> Dashboard:
   - Expected dashboard alert timeline label is `Apple Watch`.

# add acceptance criteria

## Feature-level acceptance criteria

1. `WatchTrigger.ts` exists and routes watch messages to the shared alert/location services.
2. Watch message schema includes `type`, `reason`, `createdAt`, and `watchMessageId`.
3. Duplicate watch messages are ignored.
4. Watch simulator panel exists and uses the same message path as real watch events.
5. Simulator watch SOS triggers SOS with reason `apple_watch`.
6. Hidden safety panel shows watch status and simulator controls.
7. If native watch integration is unavailable, mobile app still runs.
8. If native watch integration is implemented, SwiftUI watch app has Start Walk, Check In, and SOS controls.
9. WatchConnectivity manager sends reachable messages via `sendMessage`.
10. WatchConnectivity manager falls back to queued transfer when not reachable.
11. iPhone receiver validates and forwards watch messages to React Native.
12. Dashboard displays watch-triggered SOS as `Apple Watch`.
13. Tests cover message handling, duplicate prevention, simulator trigger, and dashboard reason.

## Project-level acceptance criteria for this file

1. The original Apple Watch-first smartwatch plan is preserved.
2. The specification clearly distinguishes real native watch work from simulator fallback.
3. Native build risks and sequencing are documented.
4. The future implementation agent can implement either the simulator-only or full native path without additional discovery.
