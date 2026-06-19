export type VolumeButtonTriggerStatus =
  | "disabled"
  | "armed"
  | "listening"
  | "matched"
  | "cooldown"
  | "error"
  | "unsupported";

export type VolumeButtonTriggerConfig = {
  enabled: boolean;
  requiredPresses: number;
  windowMs: number;
  cooldownMs: number;
  resetVolumeLevel: number;
  minDeltaToCount: number;
};

export type VolumePressEvent = {
  atMs: number;
  volume: number;
  direction: "up" | "down" | "unknown";
};

const defaultConfig: VolumeButtonTriggerConfig = {
  enabled: false,
  requiredPresses: 3,
  windowMs: 1_200,
  cooldownMs: 10_000,
  resetVolumeLevel: 0.5,
  minDeltaToCount: 0.01,
};

export class VolumeButtonTrigger {
  private config = defaultConfig;
  private presses: VolumePressEvent[] = [];
  private status: VolumeButtonTriggerStatus = "disabled";
  private lastVolume: number | null = null;
  private cooldownUntilMs = 0;

  constructor(private onMatch: () => Promise<void> | void = () => undefined) {}

  async setArmed(armed: boolean) {
    this.config = { ...this.config, enabled: armed };
    this.status = armed ? "listening" : "disabled";
    this.presses = [];
  }

  configure(config: Partial<VolumeButtonTriggerConfig>) {
    this.config = {
      ...this.config,
      ...config,
      requiredPresses: Math.min(
        5,
        Math.max(2, config.requiredPresses ?? this.config.requiredPresses),
      ),
      windowMs: Math.min(
        3_000,
        Math.max(500, config.windowMs ?? this.config.windowMs),
      ),
      resetVolumeLevel: Math.min(
        0.9,
        Math.max(0.1, config.resetVolumeLevel ?? this.config.resetVolumeLevel),
      ),
      cooldownMs: Math.max(3_000, config.cooldownMs ?? this.config.cooldownMs),
    };
  }

  handleVolumeEvent(volume: number, nowMs = Date.now()) {
    if (!this.config.enabled || this.status === "disabled") return false;
    if (nowMs < this.cooldownUntilMs) {
      this.status = "cooldown";
      return false;
    }

    const direction =
      this.lastVolume === null
        ? "unknown"
        : volume > this.lastVolume
          ? "up"
          : volume < this.lastVolume
            ? "down"
            : "unknown";
    const delta =
      this.lastVolume === null ? 1 : Math.abs(volume - this.lastVolume);
    this.lastVolume = volume;
    if (delta < this.config.minDeltaToCount) return false;

    this.presses.push({ atMs: nowMs, volume, direction });
    this.presses = this.presses.filter(
      (event) => nowMs - event.atMs <= this.config.windowMs,
    );

    if (this.presses.length < this.config.requiredPresses) return false;
    this.status = "matched";
    this.presses = [];
    this.cooldownUntilMs = nowMs + this.config.cooldownMs;
    void this.onMatch();
    return true;
  }

  recordPress(nowMs = Date.now()) {
    const nextVolume =
      this.lastVolume === null || this.lastVolume < this.config.resetVolumeLevel
        ? this.config.resetVolumeLevel + 0.08
        : this.config.resetVolumeLevel - 0.08;
    return this.handleVolumeEvent(nextVolume, nowMs);
  }

  simulatePress(nowMs = Date.now()) {
    return this.recordPress(nowMs);
  }

  getStatus() {
    return this.status;
  }

  getRecentPresses() {
    return [...this.presses];
  }
}
