# Feature 9: Voice-Activated Custom Phrase

## Existing Solution Fit

Use Picovoice Porcupine for offline wake-word detection. Its React Native binding handles microphone capture and realtime keyword detection. Use Rhino for offline speech-to-intent if you want a second-stage custom intent recognizer.

## Hackathon Implementation

Two levels:

### Level 1: Wake Phrase Only

Phrase: “blue umbrella” or “start my walk.”

```ts
class VoicePhraseTrigger {
  async start() {
    this.manager = await PorcupineManager.fromKeywordPaths(
      PICOVOICE_ACCESS_KEY,
      [keywordPath],
      (keywordIndex) => {
        AlertStateMachine.startSOS("voice_phrase");
      }
    );

    await this.manager.start();
  }
}
```

### Level 2: Wake Phrase + Intent

```text
Wake phrase detected
  -> start Rhino intent
  -> if intent is "send_sos", trigger SOS
```

## Demo Shortcut

Because custom wake-word file generation can take time:

- Use a built-in keyword for initial demo.
- UI says “Custom phrase armed.”
- Later swap in custom `.ppn`.

## Files

```text
apps/mobile/src/safety/triggers/VoicePhraseTrigger.ts
apps/mobile/src/safety/ui/TriggerSettingsScreen.tsx
```

## Acceptance Criteria

- Saying the phrase triggers SOS.
- The hidden panel shows “Voice trigger armed.”
- Works offline after initialization/model setup.
