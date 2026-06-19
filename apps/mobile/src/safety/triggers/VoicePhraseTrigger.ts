export type VoicePhraseTriggerStatus =
  | "disabled"
  | "permission_required"
  | "loading_model"
  | "armed"
  | "listening"
  | "detected"
  | "cooldown"
  | "error"
  | "unsupported";

export type VoicePhraseConfig = {
  enabled: boolean;
  displayPhrase: string;
  sensitivity: number;
  cooldownMs: number;
  requireWalkActive: boolean;
};

export interface VoicePhraseAdapter {
  start(config: VoicePhraseConfig, onDetected: () => void): Promise<void>;
  stop(): Promise<void>;
}

class UnsupportedVoicePhraseAdapter implements VoicePhraseAdapter {
  start(): Promise<void> {
    return Promise.reject(
      new Error(
        "PICOVOICE_UNAVAILABLE: install Picovoice React Native packages and configure access key",
      ),
    );
  }

  stop(): Promise<void> {
    return Promise.resolve();
  }
}

export class VoicePhraseTrigger {
  private config: VoicePhraseConfig = {
    enabled: false,
    displayPhrase: "blue umbrella",
    sensitivity: 0.65,
    cooldownMs: 15_000,
    requireWalkActive: true,
  };
  private status: VoicePhraseTriggerStatus = "disabled";
  private cooldownUntilMs = 0;

  constructor(
    private onDetected: () => Promise<void> | void = () => undefined,
    private adapter: VoicePhraseAdapter = new UnsupportedVoicePhraseAdapter(),
  ) {}

  async start(config: Partial<VoicePhraseConfig> = {}) {
    this.config = {
      ...this.config,
      ...config,
      enabled: config.enabled ?? true,
    };
    if (!this.config.enabled) {
      this.status = "disabled";
      return;
    }
    if (!process.env.EXPO_PUBLIC_PICOVOICE_ACCESS_KEY) {
      this.status = "error";
      throw new Error("EXPO_PUBLIC_PICOVOICE_ACCESS_KEY is not configured");
    }
    this.status = "loading_model";
    await this.adapter.start(this.config, () => this.handleDetection());
    this.status = "listening";
  }

  async stop() {
    await this.adapter.stop();
    this.status = "disabled";
  }

  async setArmed(armed: boolean) {
    if (armed) await this.start({ enabled: true });
    else await this.stop();
  }

  handleDetection(nowMs = Date.now()) {
    if (nowMs < this.cooldownUntilMs) {
      this.status = "cooldown";
      return false;
    }
    this.status = "detected";
    this.cooldownUntilMs = nowMs + this.config.cooldownMs;
    void this.onDetected();
    return true;
  }

  simulateDetectionForDemo(nowMs = Date.now()) {
    return this.handleDetection(nowMs);
  }

  simulatePhrase(spoken: string) {
    if (spoken.trim().toLowerCase() !== this.config.displayPhrase) return false;
    return this.simulateDetectionForDemo();
  }

  isArmed() {
    return this.status === "listening" || this.status === "armed";
  }

  getStatus() {
    return this.status;
  }
}
