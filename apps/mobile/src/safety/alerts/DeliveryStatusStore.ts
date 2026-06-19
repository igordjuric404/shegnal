import { DeliveryAttempt, DeliveryChannel, DeliveryStatus } from "../types";

export class DeliveryStatusStore {
  private attempts = new Map<DeliveryChannel, DeliveryAttempt>();

  set(channel: DeliveryChannel, status: DeliveryStatus, detail: string) {
    const now = new Date().toISOString();
    this.attempts.set(channel, {
      id: `${channel}-${now}`,
      channel,
      status,
      detail,
      updatedAt: now,
    });
  }

  list() {
    return Array.from(this.attempts.values());
  }
}
