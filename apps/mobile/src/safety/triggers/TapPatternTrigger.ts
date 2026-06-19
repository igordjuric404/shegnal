export type TapPatternConfig = {
  intervalsMs: number[];
  peakMagnitudes: number[];
  toleranceRatio: number;
  minPeakMagnitude: number;
};

export function matchesPattern(
  observed: number[],
  expected: number[],
  toleranceRatio = 0.35,
) {
  if (observed.length !== expected.length) return false;
  return observed.every((value, i) => {
    const expectedValue = expected[i];
    const delta = Math.abs(value - expectedValue);
    return delta <= expectedValue * toleranceRatio;
  });
}

export class TapPatternTrigger {
  private config: TapPatternConfig = {
    intervalsMs: [180, 180, 180, 520, 420, 420],
    peakMagnitudes: [],
    toleranceRatio: 0.35,
    minPeakMagnitude: 1.35,
  };

  record(intervalsMs: number[], peakMagnitudes: number[] = []) {
    this.config = { ...this.config, intervalsMs, peakMagnitudes };
  }

  detect(intervalsMs: number[]) {
    return matchesPattern(
      intervalsMs,
      this.config.intervalsMs,
      this.config.toleranceRatio,
    );
  }

  getConfig() {
    return this.config;
  }
}
