# Feature 7: Native Action Button / App Shortcut Trigger

# Executive Summary

This file expands the native Action Button / App Shortcut trigger plan into an implementation-ready blueprint.

The original intent is preserved: expose a native iOS safety action that can be invoked through App Shortcuts, Siri, Shortcuts, Spotlight, and the iPhone Action Button on supported devices. The existing plan correctly proposes Apple App Intents and a faster deep-link fallback. This expanded specification defines the native Swift implementation, React Native bridge, App Group/UserDefaults handoff, deep-link fallback, polling/event strategy, idempotency, status UI, tests, and acceptance criteria.

Primary implementation goal:

```text
User invokes App Shortcut / Action Button / Siri phrase
  -> native AppIntent writes pending safety trigger
  -> React Native reads trigger
  -> React Native calls AlertStateMachine.startSOS("action_button")
  -> dashboard shows reason = action_button
```

Hackathon priority: implement a reliable trigger path even if actual Action Button hardware is unavailable. The fallback must allow an Apple Shortcut or deep link to trigger the same internal flow.

# Global Dependencies

## Required project dependencies

- iOS buildable React Native / Expo dev build project.
- Shared `AlertStateMachine`.
- Feature 4 hidden panel for shortcut configuration/status.
- iOS native module support.
- URL scheme support for deep-link fallback.

## Apple platform requirements

- App Intents framework.
- iOS version that supports App Intents/App Shortcuts.
- iPhone Action Button test requires supported hardware.
- Siri/Shortcuts fallback can work without Action Button hardware.

## Documentation references

- Apple App Intents: https://developer.apple.com/documentation/appintents/
- Apple App Shortcuts / Action Button docs are within App Intents documentation.
- Expo Apple Targets/prebuild if applicable: https://github.com/EvanBacon/expo-apple-targets

## Required configuration

App Group identifier if using shared UserDefaults between intent and app:

```text
group.com.yourteam.safewalk
```

URL scheme fallback:

```text
safewalk://sos?action=action_button
```

Expo config example:

```json
{
  "scheme": "safewalk",
  "ios": {
    "bundleIdentifier": "com.yourteam.safewalk"
  }
}
```

Native entitlements if using App Group:

```xml
<key>com.apple.security.application-groups</key>
<array>
  <string>group.com.yourteam.safewalk</string>
</array>
```

## Assumptions

1. The App Intent itself must be lightweight and should not rely on the React Native JS runtime being active.
2. The native intent should write a pending trigger record; JS should handle full SOS workflow.
3. Deep link fallback is acceptable for hackathon if App Intent setup takes too long.
4. Trigger idempotency is required because Shortcuts can be invoked multiple times.

### Expanded Implementation Plan

## 1. Define trigger event schema

Create:

```text
apps/mobile/src/safety/triggers/actionButton.types.ts
```

Types:

```ts
export type NativeSafetyTriggerKind =
  | "action_button"
  | "app_shortcut"
  | "siri_shortcut"
  | "deep_link";

export type NativeSafetyTriggerEvent = {
  id: string;
  kind: NativeSafetyTriggerKind;
  reason: "action_button";
  createdAt: string;
  sourceDescription?: string;
};
```

Native UserDefaults keys:

```ts
export const NATIVE_SAFETY_TRIGGER_KEYS = {
  pendingTriggerJson: "pending_safety_trigger_json",
  pendingTriggerKind: "pending_safety_trigger",
  pendingTriggerTimestamp: "pending_safety_trigger_ts",
};
```

Rules:

1. Every native trigger has a UUID.
2. JS de-duplicates by UUID.
3. If native side only provides old simple keys, JS maps them to a generated event.
4. Trigger reason sent to alert system is `action_button`.

## 2. Create native App Intent

Create Swift files:

```text
ios/<AppName>/SafetyIntents/SendSOSIntent.swift
ios/<AppName>/SafetyIntents/SafetyShortcuts.swift
ios/<AppName>/SafetyIntents/SafetyIntentWriter.swift
```

`SafetyIntentWriter.swift`:

```swift
import Foundation

struct SafetyIntentWriter {
    static let appGroup = "group.com.yourteam.safewalk"
    static let pendingTriggerJsonKey = "pending_safety_trigger_json"

    static func writeTrigger(kind: String) {
        let defaults = UserDefaults(suiteName: appGroup) ?? UserDefaults.standard

        let payload: [String: Any] = [
            "id": UUID().uuidString,
            "kind": kind,
            "reason": "action_button",
            "createdAt": ISO8601DateFormatter().string(from: Date()),
            "sourceDescription": "iOS App Intent"
        ]

        if let data = try? JSONSerialization.data(withJSONObject: payload),
           let json = String(data: data, encoding: .utf8) {
            defaults.set(json, forKey: pendingTriggerJsonKey)
            defaults.synchronize()
        }

        // Legacy/simple fallback keys:
        defaults.set(kind, forKey: "pending_safety_trigger")
        defaults.set(Date().timeIntervalSince1970, forKey: "pending_safety_trigger_ts")
    }
}
```

`SendSOSIntent.swift`:

```swift
import AppIntents

struct SendSOSIntent: AppIntent {
    static var title: LocalizedStringResource = "Send Safety Alert"
    static var description = IntentDescription("Sends a safety SOS alert.")

    func perform() async throws -> some IntentResult {
        SafetyIntentWriter.writeTrigger(kind: "action_button")
        return .result()
    }
}
```

`SafetyShortcuts.swift`:

```swift
import AppIntents

struct SafetyShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: SendSOSIntent(),
            phrases: [
                "Send safety alert with \(.applicationName)",
                "Start safe walk with \(.applicationName)"
            ],
            shortTitle: "Safety Alert",
            systemImageName: "location.fill"
        )
    }
}
```

Implementation requirements:

1. Ensure Swift files are included in the correct iOS app target.
2. Ensure App Group entitlement exists if using suiteName.
3. If App Group setup fails, use `UserDefaults.standard` for hackathon and document limitation.
4. Build once in Xcode to verify App Intents compile.

## 3. Implement native React Native module

Create:

```text
ios/<AppName>/SafetyIntents/NativeSafetyIntentModule.swift
ios/<AppName>/SafetyIntents/NativeSafetyIntentModule.m
```

Methods:

```swift
@objc(NativeSafetyIntent)
class NativeSafetyIntent: NSObject {
    @objc func getPendingTrigger(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
        let defaults = UserDefaults(suiteName: SafetyIntentWriter.appGroup) ?? UserDefaults.standard
        let json = defaults.string(forKey: SafetyIntentWriter.pendingTriggerJsonKey)
        resolve(json)
    }

    @objc func clearPendingTrigger(_ triggerId: NSString, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
        let defaults = UserDefaults(suiteName: SafetyIntentWriter.appGroup) ?? UserDefaults.standard
        defaults.removeObject(forKey: SafetyIntentWriter.pendingTriggerJsonKey)
        defaults.removeObject(forKey: "pending_safety_trigger")
        defaults.removeObject(forKey: "pending_safety_trigger_ts")
        defaults.synchronize()
        resolve(true)
    }
}
```

Objective-C bridge file:

```objc
#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(NativeSafetyIntent, NSObject)
RCT_EXTERN_METHOD(getPendingTrigger:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(clearPendingTrigger:(NSString *)triggerId resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
@end
```

If the project uses the New Architecture/TurboModules, adapt to existing native module pattern. For hackathon, classic bridge is acceptable if the project supports it.

## 4. Implement React Native `ShortcutDeepLinkTrigger`

Create:

```text
apps/mobile/src/safety/triggers/ShortcutDeepLinkTrigger.ts
```

Interface:

```ts
export class ShortcutDeepLinkTrigger {
  async start(): Promise<void>;
  async stop(): Promise<void>;
  async pollPendingNativeTrigger(): Promise<void>;
  async handleDeepLink(url: string): Promise<void>;
  getStatus(): "not_configured" | "listening" | "triggered" | "error";
}
```

`pollPendingNativeTrigger()` steps:

1. Check `Platform.OS === "ios"`.
2. Check that `NativeModules.NativeSafetyIntent` exists.
3. Call `getPendingTrigger()`.
4. If null/empty, return.
5. Parse JSON.
6. Validate event:
   - `reason === "action_button"`.
   - `id` exists or generate fallback.
7. If event ID already handled, clear pending trigger and return.
8. Store event ID in `seenNativeTriggerIds`.
9. Call `AlertStateMachine.startSOS("action_button")`.
10. Clear pending trigger.
11. Update status to `triggered`.

Polling cadence:

1. Poll on app start.
2. Poll when app enters foreground.
3. Poll every 1 second while hidden panel/demo panel is open.
4. Do not poll constantly forever in production mode.

## 5. Implement deep-link fallback

Configure app scheme in Expo/app config:

```json
{
  "scheme": "safewalk"
}
```

Add link handler:

```ts
import * as Linking from "expo-linking";

export function startSafetyDeepLinkListener() {
  const sub = Linking.addEventListener("url", ({ url }) => {
    ShortcutDeepLinkTrigger.handleDeepLink(url);
  });

  Linking.getInitialURL().then((url) => {
    if (url) ShortcutDeepLinkTrigger.handleDeepLink(url);
  });

  return () => sub.remove();
}
```

Deep link parsing rules:

1. Accept:
   - `safewalk://sos?action=action_button`
   - `safewalk://safety/sos?action=action_button`
2. Reject unknown schemes.
3. Reject unknown actions.
4. Generate trigger event:
   - `kind: "deep_link"`.
   - `reason: "action_button"`.
5. Call same dedupe + alert path.

Apple Shortcut fallback setup:

1. User creates Shortcut:
   - Action: Open URL.
   - URL: `safewalk://sos?action=action_button`.
2. User assigns Shortcut to Action Button.
3. Pressing Action Button opens URL and triggers SOS.
4. For demo, Siri can also run the Shortcut.

## 6. Add hidden panel status and setup instructions

Update:

```text
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
apps/mobile/src/safety/ui/TriggerSettingsScreen.tsx
```

Add card:

```text
Action Button / Shortcut
Status: Listening / Native module unavailable / Deep link configured
Last trigger: <timestamp>
Actions:
  Test Shortcut Trigger
  Copy Deep Link
  Poll Native Trigger Now
```

Test button:

```ts
ShortcutDeepLinkTrigger.handleDeepLink("safewalk://sos?action=action_button");
```

Setup instructions text:

```text
For demo fallback:
1. Open Apple Shortcuts.
2. Create a Shortcut named "Safety Alert".
3. Add "Open URL".
4. Use safewalk://sos?action=action_button.
5. Assign Shortcut to Action Button or run via Siri.
```

## 7. Ensure alert reason mapping

Update shared alert reason type:

```ts
type AlertReason =
  | ...
  | "action_button"
  | "app_shortcut";
```

Preferred for this feature:

- Use `action_button` for App Intent and deep link fallback so dashboard label stays consistent.
- Optionally store metadata kind `app_shortcut`, `siri_shortcut`, or `deep_link`.

Dashboard label:

```ts
const ALERT_REASON_LABELS = {
  action_button: "Action Button / App Shortcut",
};
```

## 8. Add idempotency and cooldown

Rules:

1. Ignore same trigger ID more than once.
2. If SOS is already active, do not create a second SOS alert.
3. If an Action Button trigger arrives during SOS countdown, keep first countdown.
4. If user presses repeatedly within 5 seconds, ignore duplicates and show status.
5. Store handled IDs in memory; optional SQLite for crash/restart.

### Dependencies and Interactions

## Files created or changed

Native iOS:

```text
ios/<AppName>/SafetyIntents/SendSOSIntent.swift
ios/<AppName>/SafetyIntents/SafetyShortcuts.swift
ios/<AppName>/SafetyIntents/SafetyIntentWriter.swift
ios/<AppName>/SafetyIntents/NativeSafetyIntentModule.swift
ios/<AppName>/SafetyIntents/NativeSafetyIntentModule.m
ios/<AppName>/<AppName>.entitlements
```

Mobile:

```text
apps/mobile/src/safety/triggers/actionButton.types.ts
apps/mobile/src/safety/triggers/ShortcutDeepLinkTrigger.ts
apps/mobile/src/safety/triggers/startSafetyDeepLinkListener.ts
apps/mobile/src/safety/ui/TriggerSettingsScreen.tsx
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
apps/mobile/src/safety/types.ts
```

Server/web:

```text
apps/server/src/modules/safety/safety.types.ts
apps/web/src/features/safety/components/AlertTimeline.tsx
```

## Feature interactions

- Calls `AlertStateMachine.startSOS("action_button")`.
- Feature 11 delivers SOS.
- Feature 12 starts audio after SOS.
- Feature 4 displays setup/status.
- Feature 13 reverse audio flow works automatically through SOS.

### Edge Cases and Risks

1. App Intent compiles but does not appear in Shortcuts until reinstall/rebuild.
2. App Group entitlement misconfiguration causes native intent and app not to share UserDefaults.
3. React Native bridge unavailable when app is launched through Shortcut.
4. Deep link opens app but navigation handler not initialized yet.
5. Action Button hardware unavailable.
6. User presses Action Button repeatedly.
7. Native module fails on Android because it is iOS-only.
8. App Shortcut phrase conflicts or does not register immediately.
9. Shortcut opens URL but app is already in SOS active state.
10. App state is killed and JS handles initial URL late.

Mitigations:

1. Implement deep-link fallback first.
2. Poll pending native trigger on app startup and foreground.
3. Keep native intent as a simple write-only operation.
4. Use idempotency IDs.
5. Show manual setup instructions.

# Implementation Order

1. Add alert reason `action_button`.
2. Implement deep-link listener and handler.
3. Add hidden panel test button using deep link.
4. Verify deep-link path triggers SOS and dashboard reason.
5. Add native App Intent Swift files.
6. Add App Shortcuts provider.
7. Add App Group/UserDefaults writer.
8. Add native React Native module to read/clear pending event.
9. Add polling on app start/foreground.
10. Verify Shortcut appears and can run.
11. Assign Shortcut to Action Button if hardware available.
12. Add tests.

# add tests

## Unit tests: deep-link handler

1. Valid URL:
   - Input: `safewalk://sos?action=action_button`.
   - Expected: calls `AlertStateMachine.startSOS("action_button")`.

2. Valid alternate URL:
   - Input: `safewalk://safety/sos?action=action_button`.
   - Expected: triggers SOS.

3. Invalid scheme:
   - Input: `https://example.com`.
   - Expected: ignored.

4. Missing action:
   - Input: `safewalk://sos`.
   - Expected: ignored.

5. Unknown action:
   - Input: `safewalk://sos?action=foo`.
   - Expected: ignored.

6. Duplicate trigger ID:
   - Input: same event twice.
   - Expected: SOS called once.

## Unit tests: native polling

Mock `NativeModules.NativeSafetyIntent`.

1. No native module:
   - Expected: status `not_configured`, no crash.

2. Null pending trigger:
   - Expected: no action.

3. Valid JSON:
   - Expected: SOS triggered and clear called.

4. Invalid JSON:
   - Expected: clear or ignore with status `error`.

5. Duplicate JSON ID:
   - Expected: clear called but SOS not called twice.

6. Native clear failure:
   - Expected: action still triggered once; error logged.

## Native/manual tests

1. Build iOS app.
2. Confirm Swift files compile.
3. Open Shortcuts.
4. Confirm "Send Safety Alert" appears as an app action.
5. Run shortcut from Shortcuts app.
6. Confirm mobile triggers SOS.
7. Create "Open URL" fallback shortcut.
8. Run fallback shortcut.
9. Confirm same SOS path.
10. If supported iPhone available, assign shortcut to Action Button and press.
11. Confirm dashboard reason is `Action Button / App Shortcut`.

## Integration tests

1. Trigger deep link.
2. Verify server receives SOS with reason `action_button`.
3. Verify delivery gateway starts.
4. Verify audio stream starts if Feature 12 enabled.
5. Verify dashboard timeline label is correct.

# add acceptance criteria

## Feature-level acceptance criteria

1. `ShortcutDeepLinkTrigger.ts` exists.
2. Deep link `safewalk://sos?action=action_button` triggers SOS.
3. Alert reason is `action_button`.
4. Duplicate deep-link or native trigger events do not create duplicate SOS alerts.
5. Hidden panel includes Action Button/Shortcut status and test controls.
6. Native App Intent Swift files exist if full iOS path is implemented.
7. App Shortcut provider exposes "Send Safety Alert".
8. Native intent writes pending trigger without requiring JS runtime.
9. React Native can read and clear pending native trigger.
10. App startup/foreground polling checks for pending native triggers.
11. Deep-link fallback works even if native App Intent is not ready.
12. Dashboard displays reason as `Action Button / App Shortcut`.
13. Tests cover deep-link parsing, native polling, duplicate prevention, and dashboard integration.

## Project-level acceptance criteria for this file

1. The original Action Button/App Shortcut plan is preserved.
2. The plan includes both native App Intent and faster fallback.
3. Implementation steps, dependencies, risks, tests, and acceptance criteria are explicit.
