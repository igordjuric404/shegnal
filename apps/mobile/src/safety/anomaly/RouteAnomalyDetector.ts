import { alertStateMachine } from "../alerts/AlertStateMachine";
import { routeStore } from "../db/routeStore";
import { SafetyLocationPoint } from "../types";
import { scoreLocationAgainstProfile } from "./anomalyScoring";

export class RouteAnomalyDetector {
  private consecutiveHighScores = 0;

  async evaluate(point: SafetyLocationPoint) {
    const profile = routeStore.getProfile();
    if (!profile) return null;

    const score = scoreLocationAgainstProfile(point, profile);
    this.consecutiveHighScores =
      score.score >= 0.75 ? this.consecutiveHighScores + 1 : 0;

    if (this.consecutiveHighScores >= 2) {
      await alertStateMachine.startWarning("route_anomaly", point);
    }

    return score;
  }
}

export const routeAnomalyDetector = new RouteAnomalyDetector();
