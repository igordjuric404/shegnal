# Feature 4: Secret/Disguised Everyday App

## Hackathon Decision

Use Walk Companion, not Compass-only. It naturally justifies:

- location,
- route history,
- motion sensors,
- watch integration,
- check-ins,
- “walking safety.”

## UI Plan

Default visible app:

```text
Home:
  - “Today’s Walk”
  - map preview
  - compass heading
  - distance walked
  - weather card
  - route notes
  - battery-friendly location mode
```

Hidden safety access:

```text
Tap app title 7 times -> PIN modal
or
Long press compass needle 3 seconds -> HiddenSafetyPanel
```

Safety panel:

- safe contacts,
- triggers,
- test warning,
- test SOS,
- demo route,
- mesh status,
- audio stream status.

## Files

```text
apps/mobile/src/safety/ui/WalkCompanionHome.tsx
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
apps/mobile/src/safety/triggers/HiddenGestureTrigger.ts
```

## Acceptance Criteria

- App looks ordinary at first glance.
- Hidden panel opens reliably.
- SOS can be triggered from hidden panel.
