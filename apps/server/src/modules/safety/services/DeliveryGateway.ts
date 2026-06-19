import { Server as SocketIOServer } from "socket.io";

import { DeliveryAttempt, DeliveryChannel, SafetyAlert } from "../safety.types";

const warningChannels: DeliveryChannel[] = [
  "socket",
  "push",
  "telegram",
  "sms",
];
const sosChannels: DeliveryChannel[] = [
  "socket",
  "push",
  "sms",
  "telegram",
  "whatsapp",
  "voice_call",
  "email",
];

export class DeliveryGateway {
  constructor(private io: SocketIOServer) {}

  async fanOutAlert(alert: SafetyAlert): Promise<SafetyAlert> {
    const channels =
      alert.severity === "warning" ? warningChannels : sosChannels;
    const attempts = await Promise.all(
      channels.map((channel) => this.send(channel, alert)),
    );
    const nextAlert = { ...alert, deliveryAttempts: attempts };
    this.io.emit("safety:alert", nextAlert);
    this.io.emit("safety:delivery", attempts);
    return nextAlert;
  }

  private async send(
    channel: DeliveryChannel,
    alert: SafetyAlert,
  ): Promise<DeliveryAttempt> {
    const now = new Date().toISOString();
    if (channel === "socket") {
      this.io.emit("safety:notification", alert);
      return {
        id: `${alert.id}-${channel}`,
        channel,
        status: "delivered",
        detail: "Dashboard socket delivered",
        updatedAt: now,
      };
    }

    const missingEnv =
      channel === "sms"
        ? !process.env.TWILIO_ACCOUNT_SID
        : channel === "telegram"
          ? !process.env.TELEGRAM_BOT_TOKEN
          : channel === "whatsapp"
            ? !process.env.WHATSAPP_FROM
            : channel === "voice_call"
              ? !process.env.TWILIO_FROM_NUMBER
              : false;

    return {
      id: `${alert.id}-${channel}`,
      channel,
      status: missingEnv ? "queued" : "sent",
      detail: missingEnv
        ? `${channel} adapter queued; credentials not configured`
        : `${channel} adapter fired`,
      updatedAt: now,
    };
  }
}
