# Feature 5: Smartwatch Integration, Starting With Apple Watch

## Existing Solution Fit

React Native cannot directly write the Watch app UI. The common pattern is native SwiftUI/WatchKit app + WatchConnectivity bridge. `react-native-watch-connectivity` lets the React Native iOS app communicate with a Watch app written in Obj-C/Swift, not write the Watch app in React Native. Expo Apple Targets can generate native Apple targets while keeping Expo’s generated-native workflow; it supports targets such as widgets and app extensions and requires modern Xcode/Expo SDK versions.

## Hackathon Implementation

Build a minimal SwiftUI Watch target:

```text
Watch screen:
  - “Start Walk”
  - “Check In”
  - hidden long press / red SOS button
```

Watch -> iPhone:

```swift
WCSession.default.sendMessage([
  "type": "SOS",
  "reason": "apple_watch",
  "createdAt": ISO8601DateFormatter().string(from: Date())
], replyHandler: nil)
```

iPhone bridge:

```ts
WatchTrigger.onMessage((message) => {
  if (message.type === "SOS") {
    AlertStateMachine.startSOS("apple_watch");
  }
});
```

## Demo Shortcut

If no real Apple Watch:

- Use Watch simulator.
- Or show a “Watch simulator” panel inside the mobile app that sends the same event.

## Files

```text
targets/watch/
  WatchApp.swift
  ContentView.swift
  WatchConnectivityManager.swift

apps/mobile/src/safety/triggers/WatchTrigger.ts
```

## Acceptance Criteria

- Watch button triggers SOS on phone.
- Dashboard reason shows `apple_watch`.
- If Watch integration is too slow, the app has a Watch-simulator trigger.
