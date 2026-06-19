# Feature 7: Native Action Button / App Shortcut Trigger

## Existing Solution Fit

Apple App Intents/App Shortcuts can expose app actions to system surfaces, including Siri, Shortcuts, and the iPhone Action Button on supported devices.

## Hackathon Implementation

Create iOS native App Intent:

```swift
import AppIntents

struct SendSOSIntent: AppIntent {
    static var title: LocalizedStringResource = "Send Safety Alert"
    static var description = IntentDescription("Sends a safety SOS alert.")

    func perform() async throws -> some IntentResult {
        let defaults = UserDefaults(suiteName: "group.com.yourapp.safety")
        defaults?.set("action_button", forKey: "pending_safety_trigger")
        defaults?.set(Date().timeIntervalSince1970, forKey: "pending_safety_trigger_ts")
        return .result()
    }
}
```

Expose shortcut:

```swift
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

React Native side:

```ts
class ShortcutDeepLinkTrigger {
  async pollPendingNativeTrigger() {
    const pending = await NativeSafetyIntent.getPendingTrigger();
    if (pending === "action_button") {
      await AlertStateMachine.startSOS("action_button");
      await NativeSafetyIntent.clearPendingTrigger();
    }
  }
}
```

## Faster Fallback

If native App Intent is slow:

- Create deep link: `safewalk://sos?action=action_button`.
- User can run an Apple Shortcut that opens the deep link.
- The Action Button can run that Shortcut.

## Files

```text
ios/<AppName>/SafetyIntents/SendSOSIntent.swift
ios/<AppName>/SafetyIntents/SafetyShortcuts.swift
apps/mobile/src/safety/triggers/ShortcutDeepLinkTrigger.ts
```

## Acceptance Criteria

- App Shortcut appears in Shortcuts.
- Trigger writes pending event.
- React Native picks it up and starts SOS.
- Demo can use Siri/Shortcut if Action Button hardware is unavailable.
