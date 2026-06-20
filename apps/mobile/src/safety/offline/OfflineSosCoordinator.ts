import { audioStreamService } from "../audio/AudioStreamService";
import { configuredSafeContactPhones, demoUser } from "../config";
import { eventOutbox } from "../db/eventOutbox";
import { createMeshEnvelope } from "../mesh/MeshEnvelope";
import { meshService } from "../mesh/MeshService";
import { SafetyAlert, SafetyLocationPoint, TriggerReason } from "../types";
import { SmsFallbackService } from "./SmsFallbackService";

export class OfflineSosCoordinator {
  constructor(private smsFallback = new SmsFallbackService()) {}

  async handleSosTriggered(input: {
    alert: SafetyAlert;
    reason: TriggerReason;
    location?: SafetyLocationPoint | null;
  }) {
    eventOutbox.add({ kind: "alert", payload: input.alert });
    try {
      await meshService.broadcast(
        createMeshEnvelope(input.alert, demoUser.deviceId),
      );
    } catch (error) {
      console.warn(
        "Mesh broadcast unavailable; continuing SMS/audio offline fallback",
        error,
      );
    }
    await this.smsFallback.sendOfflineSos({
      safeContactPhones: configuredSafeContactPhones(),
      userDisplayName: input.alert.userDisplayName,
      alertId: input.alert.id,
      location: input.location,
      reason: input.reason,
    });
    await audioStreamService.startForAlert(input.alert.id, {
      initiatedBy: "demo_sos",
    });
  }
}

export const offlineSosCoordinator = new OfflineSosCoordinator();
