import { audioStreamService } from "../audio/AudioStreamService";
import { demoUser, warningChannels } from "../config";
import { eventOutbox } from "../db/eventOutbox";
import { offlineSosCoordinator } from "../offline/OfflineSosCoordinator";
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
    await audioStreamService.startForAlert(alert.id, {
      initiatedBy: "victim_sos",
    });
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
        : ([
            "socket",
            "push",
            "sms",
            "telegram",
            "whatsapp",
            "voice_call",
            "email",
          ] as const);
    const alert: SafetyAlert = {
      id: `alert-${Date.now()}`,
      userId: demoUser.id,
      userDisplayName: demoUser.name,
      severity,
      status: severity === "warning" ? "warning" : "sos_active",
      reason,
      location: location ?? null,
      sourceTransport: "local",
      createdAt: now,
      audioStatus: "idle",
      audioPolicy: {
        alertId: `alert-${Date.now()}`,
        accessMode: "victim_started_one_way",
        safeContactCanListen: true,
        safeContactCanSpeak: false,
        safeContactCanStartMicrophone: false,
        startsOnlyAfterSos: true,
      },
      deliveryAttempts: channels.map((channel) => ({
        id: `${channel}-${now}`,
        alertId: `alert-${Date.now()}`,
        channel,
        status: "pending" as const,
        detail: "Queued for delivery",
        createdAt: now,
        updatedAt: now,
      })),
    };
    alert.audioPolicy.alertId = alert.id;
    alert.deliveryAttempts = alert.deliveryAttempts.map((attempt) => ({
      ...attempt,
      alertId: alert.id,
    }));

    this.activeAlert = alert;
    eventOutbox.add({ kind: "alert", payload: alert });
    this.emit();

    try {
      const response = await AlertApi.createAlert(alert);
      this.activeAlert = response.alert;
      this.emit();
    } catch {
      if (severity === "sos") {
        await offlineSosCoordinator.handleSosTriggered({
          alert,
          reason,
          location: location ?? null,
        });
      }
    }

    return this.activeAlert ?? alert;
  }

  private emit() {
    this.listeners.forEach((listener) => listener(this.activeAlert));
  }
}

export const alertStateMachine = new AlertStateMachine();
