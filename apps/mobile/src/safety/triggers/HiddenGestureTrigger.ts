export class HiddenGestureTrigger {
  private titleTapCount = 0;
  private lastTap = 0;

  recordTitleTap(now = Date.now()) {
    if (now - this.lastTap > 2000) this.titleTapCount = 0;
    this.lastTap = now;
    this.titleTapCount += 1;
    const unlocked = this.titleTapCount >= 7;
    if (unlocked) this.titleTapCount = 0;
    return unlocked;
  }

  isCompassLongPress(durationMs: number) {
    return durationMs >= 3000;
  }
}
