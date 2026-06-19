import { audioStreamService } from "../audio/AudioStreamService";
import { warningChannels } from "../config";
import { eventOutbox } from "../db/eventOutbox";
import {
  AlertSeverity,
  DeliveryAttempt,
  SafetyAlert,
  SafetyLocationPoint,
  TriggerReason,
} from "../types";
import { AlertApi } from "./AlertApi";

type Listener = (alert: SafetyAlert | null) => void;

class AlertStateMachine {
  private activeAlert: SafetyAlert | null = null;
  private listeners = new Set<Listener>();

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    listener(this.activeAlert);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getActiveAlert() {
    return this.activeAlert;
  }

  async startWarning(reason: TriggerReason, location?: SafetyLocationPoint) {
    return this.start("warning", reason, location);
  }

  async startSOS(reason: TriggerReason, location?: SafetyLocationPoint) {
    const alert = await this.start("sos", reason, location);
    await audioStreamService.startForAlert(alert.id);
    return alert;
  }

  async resolve() {
    if (!this.activeAlert) return null;
    this.activeAlert = {
      ...this.activeAlert,
      status: "resolved",
      resolvedAt: new Date().toISOString(),
    };
    await audioStreamService.stop();
    this.emit();
    return this.activeAlert;
  }

  updateDelivery(attempt: DeliveryAttempt) {
    if (!this.activeAlert) return;
    this.activeAlert = {
      ...this.activeAlert,
      deliveryAttempts: [
        attempt,
        ...this.activeAlert.deliveryAttempts.filter(
          (existing) => existing.channel !== attempt.channel,
        ),
      ],
    };
    this.emit();
  }

  private async start(
    severity: AlertSeverity,
    reason: TriggerReason,
    location?: SafetyLocationPoint,
  ) {
    const now = new Date().toISOString();
    const channels =
      severity === "warning"
        ? warningChannels
        : (["socket", "push", "sms", "telegram", "whatsapp", "voice_call", "email"] as const);
    const alert: SafetyAlert = {
      id: `alert-${Date.now()}`,
      severity,
      status: severity === "warning" ? "warning" : "sos_active",
      reason,
      location,
      sourceTransport: "local",
      createdAt: now,
      deliveryAttempts: channels.map((channel) => ({
        id: `${channel}-${now}`,
        channel,
        status: "pending" as const,
        detail: "Queued for delivery",
        updatedAt: now,
      })),
    };

    this.activeAlert = alert;
    eventOutbox.add({ kind: "alert", payload: alert });
    this.emit();

    try {
      const response = await AlertApi.createAlert(alert);
      this.activeAlert = response.alert;
      this.emit();
    } catch {
      // Offline path is expected; mesh/SMS services consume the local outbox.
    }

    return this.activeAlert ?? alert;
  }

  private emit() {
    this.listeners.forEach((listener) => listener(this.activeAlert));
  }
}

export const alertStateMachine = new AlertStateMachine();
