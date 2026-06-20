export type TapPatternStatus =
  | "disabled"
  | "recording"
  | "armed"
  | "matched"
  | "cooldown"
  | "error";

export type TapPatternConfig = {
  intervalsMs: number[];
  peakMagnitudes: number[];
  toleranceRatio: number;
  minPeakMagnitude: number;
  requiredConfidence: number;
  cooldownMs: number;
  maxPatternDurationMs: number;
};

export type DetectedTap = {
  atMs: number;
  magnitude: number;
  rawMagnitude: number;
};

export function computeMagnitude(sample: { x: number; y: number; z: number }) {
  return Math.sqrt(
    sample.x * sample.x + sample.y * sample.y + sample.z * sample.z,
  );
}

export function removeGravityApproximation(magnitude: number) {
  return Math.abs(magnitude - 1);
}

export function isTapPeak(input: {
  magnitude: number;
  minPeakMagnitude: number;
  minGapMs: number;
  nowMs: number;
  lastPeakAtMs?: number;
}) {
  if (input.magnitude < input.minPeakMagnitude) return false;
  if (input.lastPeakAtMs && input.nowMs - input.lastPeakAtMs < input.minGapMs) {
    return false;
  }
  return true;
}

export function scorePatternMatch(
  observed: number[],
  expected: number[],
  toleranceRatio = 0.35,
) {
  if (observed.length !== expected.length) {
    return { matched: false, confidence: 0, reason: "Interval count mismatch" };
  }
  const scores = observed.map((value, index) => {
    const expectedValue = Math.max(expected[index], 1);
    const deltaRatio = Math.abs(value - expectedValue) / expectedValue;
    return Math.max(0, 1 - deltaRatio / toleranceRatio);
  });
  const confidence =
    scores.reduce((sum, value) => sum + value, 0) / scores.length;
  return {
    matched: confidence >= 0.78,
    confidence,
    reason:
      confidence >= 0.78
        ? "Pattern matched"
        : "Pattern confidence below threshold",
  };
}

export function matchesPattern(
  observed: number[],
  expected: number[],
  toleranceRatio = 0.35,
) {
  return scorePatternMatch(observed, expected, toleranceRatio).matched;
}

export class TapPatternTrigger {
  private config: TapPatternConfig = {
    intervalsMs: [180, 180, 180, 520, 420, 420],
    peakMagnitudes: [],
    toleranceRatio: 0.35,
    minPeakMagnitude: 1.35,
    requiredConfidence: 0.78,
    cooldownMs: 10_000,
    maxPatternDurationMs: 8_000,
  };
  private status: TapPatternStatus = "disabled";
  private detectedTaps: DetectedTap[] = [];
  private cooldownUntilMs = 0;

  constructor(private onMatch: () => Promise<void> | void = () => undefined) {}

  record(intervalsMs: number[], peakMagnitudes: number[] = []) {
    if (intervalsMs.length < 2)
      throw new Error("Tap pattern requires at least three taps");
    this.config = { ...this.config, intervalsMs, peakMagnitudes };
  }

  setArmed(armed: boolean) {
    this.status = armed ? "armed" : "disabled";
    this.detectedTaps = [];
  }

  startRecording() {
    this.status = "recording";
    this.detectedTaps = [];
  }

  stopRecording(save: boolean) {
    const intervals = this.detectedTaps
      .slice(1)
      .map((tap, index) => tap.atMs - this.detectedTaps[index].atMs);
    if (save && intervals.length >= 2) {
      this.record(
        intervals,
        this.detectedTaps.map((tap) => tap.magnitude),
      );
    }
    this.status = "armed";
    return this.config;
  }

  handleSample(
    sample: { x: number; y: number; z: number },
    nowMs = Date.now(),
  ) {
    if (nowMs < this.cooldownUntilMs) {
      this.status = "cooldown";
      return false;
    }
    if (this.status === "cooldown" && nowMs >= this.cooldownUntilMs) {
      this.status = "armed";
    }
    if (this.status !== "armed" && this.status !== "recording") return false;

    const rawMagnitude = computeMagnitude(sample);
    const magnitude = removeGravityApproximation(rawMagnitude);
    const lastPeakAtMs = this.detectedTaps.at(-1)?.atMs;
    if (
      !isTapPeak({
        magnitude,
        minPeakMagnitude: this.config.minPeakMagnitude,
        minGapMs: 120,
        nowMs,
        lastPeakAtMs,
      })
    ) {
      return false;
    }

    this.detectedTaps.push({ atMs: nowMs, magnitude, rawMagnitude });
    this.detectedTaps = this.detectedTaps.filter(
      (tap) => nowMs - tap.atMs <= this.config.maxPatternDurationMs,
    );

    if (this.status === "recording") return false;

    const expectedTapCount = this.config.intervalsMs.length + 1;
    if (this.detectedTaps.length < expectedTapCount) return false;
    const recent = this.detectedTaps.slice(-expectedTapCount);
    const observed = recent
      .slice(1)
      .map((tap, index) => tap.atMs - recent[index].atMs);
    const result = scorePatternMatch(
      observed,
      this.config.intervalsMs,
      this.config.toleranceRatio,
    );
    if (!result.matched || result.confidence < this.config.requiredConfidence)
      return false;

    this.status = "matched";
    this.detectedTaps = [];
    this.cooldownUntilMs = nowMs + this.config.cooldownMs;
    void this.onMatch();
    return true;
  }

  detect(intervalsMs: number[]) {
    return matchesPattern(
      intervalsMs,
      this.config.intervalsMs,
      this.config.toleranceRatio,
    );
  }

  getStatus() {
    return this.status;
  }

  getDetectedTaps() {
    return [...this.detectedTaps];
  }

  getConfig() {
    return this.config;
  }
}
