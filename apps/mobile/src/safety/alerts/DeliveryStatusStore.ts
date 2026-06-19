import { DeliveryAttempt, DeliveryChannel, DeliveryStatus } from "../types";

export class DeliveryStatusStore {
  private attempts = new Map<DeliveryChannel, DeliveryAttempt>();

  set(
    channel: DeliveryChannel,
    status: DeliveryStatus,
    detail: string,
    alertId = "local",
  ) {
    const now = new Date().toISOString();
    this.attempts.set(channel, {
      id: `${channel}-${now}`,
      alertId,
      channel,
      status,
      detail,
      createdAt: now,
      updatedAt: now,
    });
  }

  list() {
    return Array.from(this.attempts.values());
  }
}
