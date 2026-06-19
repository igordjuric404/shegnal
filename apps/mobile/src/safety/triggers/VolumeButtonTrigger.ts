export class VolumeButtonTrigger {
  private presses: number[] = [];

  recordPress(now = Date.now()) {
    this.presses.push(now);
    this.presses = this.presses.filter((time) => now - time < 1200);
    const matched = this.presses.length >= 3;
    if (matched) this.presses = [];
    return matched;
  }
}
