# Feature 8: Volume Button Trigger

## Existing Solution Fit

Use `react-native-volume-manager`. It can observe volume changes from React Native on iOS and Android. iOS does not expose arbitrary direct hardware button events, but volume changes can be observed through AVAudioSession `outputVolume`; only the user directly sets system volume.

## Hackathon Implementation

```ts
class VolumeButtonTrigger {
  private presses: number[] = [];

  async start() {
    await VolumeManager.setVolume(0.5);
    VolumeManager.addVolumeListener(({ volume }) => {
      const now = Date.now();
      this.presses.push(now);
      this.presses = this.presses.filter((t) => now - t < 1200);

      if (this.presses.length >= 3) {
        AlertStateMachine.startSOS("volume_pattern");
        this.presses = [];
      }

      // reset to midpoint so repeated presses remain detectable
      VolumeManager.setVolume(0.5);
    });
  }
}
```

## Hackathon Caveats

- Works best foreground/armed.
- May affect actual system volume.
- For demo, show visual “volume press detected” overlay.

## Acceptance Criteria

- Three quick volume presses trigger SOS.
- Dashboard reason shows `volume_pattern`.
