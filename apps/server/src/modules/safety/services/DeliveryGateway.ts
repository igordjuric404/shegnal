import { Buffer } from "buffer";

import { Server as SocketIOServer } from "socket.io";

import {
  DeliveryAttempt,
  DeliveryChannel,
  DeliveryStatus,
  SafeContact,
  SafetyAlert,
} from "../safety.types";
import { safetyStore } from "./SafetyStore";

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

interface SendResult {
  status: DeliveryStatus;
  detail: string;
  providerMessageId?: string;
  providerStatus?: string;
  error?: string;
}

function nowIso() {
  return new Date().toISOString();
}

function reasonLabel(reason: string) {
  return reason.replaceAll("_", " ");
}

function mapsUrl(alert: SafetyAlert) {
  if (!alert.location) return undefined;
  return `https://maps.google.com/?q=${alert.location.lat},${alert.location.lon}`;
}

function dashboardUrl(alert: SafetyAlert) {
  const baseUrl =
    process.env.SAFETY_DASHBOARD_BASE_URL ||
    process.env.APP_ORIGIN ||
    "http://localhost:3000";
  return `${baseUrl.replace(/\/$/, "")}/?alertId=${encodeURIComponent(alert.id)}`;
}

function acknowledgeUrl(alert: SafetyAlert) {
  return `${dashboardUrl(alert)}&ack=1`;
}

export class AlertMessageComposer {
  composeText(alert: SafetyAlert) {
    const type = alert.severity === "sos" ? "SOS" : "WARNING";
    const location = mapsUrl(alert) ?? "Location unavailable";
    const accuracy = alert.location?.accuracyMeters
      ? ` Accuracy: ${Math.round(alert.location.accuracyMeters)}m.`
      : "";
    const audio =
      alert.severity === "sos"
        ? ` Live audio may be available after SOS starts: ${dashboardUrl(alert)}.`
        : "";

    return `${type} from ${alert.userDisplayName}. Reason: ${reasonLabel(alert.reason)}. Location: ${location}.${accuracy} Alert ID: ${alert.id}. Dashboard: ${dashboardUrl(alert)}. Acknowledge: ${acknowledgeUrl(alert)}.${audio}`.slice(
      0,
      1_400,
    );
  }

  composeSms(alert: SafetyAlert) {
    return this.composeText(alert).slice(0, 480);
  }

  composeVoiceTwiml(alert: SafetyAlert) {
    const escaped = this.composeSms(alert)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
    return `<Response><Say voice="alice">${escaped}</Say></Response>`;
  }

  composeEmail(alert: SafetyAlert) {
    const subject =
      alert.severity === "sos"
        ? `SOS from ${alert.userDisplayName}`
        : `Warning for ${alert.userDisplayName}`;
    const text = this.composeText(alert);
    return {
      subject,
      text,
      html: `<p>${text}</p>`,
    };
  }
}

export class DeliveryGateway {
  private readonly composer = new AlertMessageComposer();

  constructor(private io: SocketIOServer) {}

  async fanOutAlert(alert: SafetyAlert): Promise<SafetyAlert> {
    await safetyStore.load();
    const contacts = safetyStore.getSafeContactsForAlert(alert);
    const channels =
      alert.severity === "warning" ? warningChannels : sosChannels;
    const attempts: DeliveryAttempt[] = [
      ...(alert.deliveryAttempts ?? []).filter(
        (attempt) => attempt.channel === "mesh",
      ),
    ];

    for (const contact of contacts) {
      for (const channel of channels) {
        if (!contact.channels.includes(channel)) {
          attempts.push(
            this.makeAttempt(alert, contact, channel, {
              status: "skipped",
              detail: "Safe contact has not enabled this channel",
            }),
          );
          continue;
        }
        const attempt = await this.sendOne(alert, contact, channel);
        attempts.push(attempt);
        this.io.emit("alert:delivery-updated", attempt);
        this.io.emit("safety:delivery", attempt);
      }
    }

    if (contacts.length === 0) {
      attempts.push(
        this.makeAttempt(alert, null, "socket", {
          status: "failed",
          detail: "No safe contacts are configured for this alert",
        }),
      );
    }

    const delivered = { ...alert, deliveryAttempts: attempts };
    this.io.emit("safety:alert", delivered);
    this.io.emit(`user:${alert.userId}:dashboard`, delivered);
    return delivered;
  }

  private async sendOne(
    alert: SafetyAlert,
    contact: SafeContact,
    channel: DeliveryChannel,
  ): Promise<DeliveryAttempt> {
    const sendingAttempt = this.makeAttempt(alert, contact, channel, {
      status: "sending",
      detail: "Sending",
    });
    this.io.emit("alert:delivery-updated", sendingAttempt);

    try {
      const result = await this.send(channel, alert, contact);
      return this.makeAttempt(alert, contact, channel, result);
    } catch (error) {
      return this.makeAttempt(alert, contact, channel, {
        status: "failed",
        detail: `${channel} failed`,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private makeAttempt(
    alert: SafetyAlert,
    contact: SafeContact | null,
    channel: DeliveryChannel,
    result: SendResult,
  ): DeliveryAttempt {
    const timestamp = nowIso();
    return {
      id: `${alert.id}-${contact?.id ?? "system"}-${channel}-${timestamp}`,
      alertId: alert.id,
      contactId: contact?.id,
      channel,
      status: result.status,
      detail: result.detail,
      providerMessageId: result.providerMessageId,
      providerStatus: result.providerStatus,
      error: result.error,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  }

  private async send(
    channel: DeliveryChannel,
    alert: SafetyAlert,
    contact: SafeContact,
  ): Promise<SendResult> {
    if (channel === "socket") return this.sendSocket(alert, contact);
    if (channel === "push") return this.sendExpoPush(alert, contact);
    if (channel === "sms") return this.sendTwilioSms(alert, contact);
    if (channel === "telegram") return this.sendTelegram(alert, contact);
    if (channel === "whatsapp") return this.sendTwilioWhatsApp(alert, contact);
    if (channel === "voice_call") return this.sendTwilioVoice(alert, contact);
    if (channel === "email") return this.sendEmail(alert, contact);
    return {
      status: "skipped",
      detail: `${channel} is not sent by server fanout`,
    };
  }

  private async sendSocket(
    alert: SafetyAlert,
    contact: SafeContact,
  ): Promise<SendResult> {
    this.io.emit("safety:notification", alert);
    this.io.emit(`contact:${contact.id}:alerts`, alert);
    this.io.emit(`user:${alert.userId}:dashboard`, alert);
    return {
      status: "delivered",
      detail: "Dashboard socket event emitted",
    };
  }

  private async sendExpoPush(
    alert: SafetyAlert,
    contact: SafeContact,
  ): Promise<SendResult> {
    const token = contact.pushToken;
    if (!token) {
      return {
        status: "skipped",
        detail: "No Expo push token configured for safe contact",
      };
    }

    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to: token,
        title:
          alert.severity === "sos"
            ? `SOS from ${alert.userDisplayName}`
            : `Warning for ${alert.userDisplayName}`,
        body: this.composer.composeSms(alert),
        data: {
          alertId: alert.id,
          type: alert.severity,
          dashboardUrl: dashboardUrl(alert),
        },
      }),
    });
    const body = (await response.json().catch(() => null)) as {
      data?: { id?: string; status?: string; message?: string };
    } | null;
    if (!response.ok || body?.data?.status === "error") {
      return {
        status: "failed",
        detail: "Expo push provider rejected notification",
        error: body?.data?.message ?? response.statusText,
      };
    }
    return {
      status: "sent",
      detail: "Expo push notification sent",
      providerMessageId: body?.data?.id,
      providerStatus: body?.data?.status,
    };
  }

  private async sendTwilioSms(
    alert: SafetyAlert,
    contact: SafeContact,
  ): Promise<SendResult> {
    const to = contact.phone || process.env.TWILIO_SAFE_CONTACT_NUMBER;
    const from = process.env.TWILIO_FROM_NUMBER;
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!to || !from || !accountSid || !authToken) {
      return {
        status: "skipped",
        detail: "Twilio SMS credentials or recipient are not configured",
      };
    }

    return this.twilioPost(
      accountSid,
      authToken,
      "Messages.json",
      {
        From: from,
        To: to,
        Body: this.composer.composeSms(alert),
      },
      "Twilio SMS sent",
    );
  }

  private async sendTwilioWhatsApp(
    alert: SafetyAlert,
    contact: SafeContact,
  ): Promise<SendResult> {
    const to = contact.whatsapp || process.env.WHATSAPP_TO;
    const from = process.env.WHATSAPP_FROM;
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!to || !from || !accountSid || !authToken) {
      return {
        status: "skipped",
        detail: "WhatsApp sandbox credentials or recipient are not configured",
      };
    }

    return this.twilioPost(
      accountSid,
      authToken,
      "Messages.json",
      {
        From: from,
        To: to,
        Body: this.composer.composeSms(alert),
      },
      "Twilio WhatsApp message sent",
    );
  }

  private async sendTwilioVoice(
    alert: SafetyAlert,
    contact: SafeContact,
  ): Promise<SendResult> {
    const to = contact.phone || process.env.TWILIO_SAFE_CONTACT_NUMBER;
    const from = process.env.TWILIO_FROM_NUMBER;
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!to || !from || !accountSid || !authToken) {
      return {
        status: "skipped",
        detail: "Twilio voice credentials or recipient are not configured",
      };
    }

    return this.twilioPost(
      accountSid,
      authToken,
      "Calls.json",
      {
        From: from,
        To: to,
        Twiml: this.composer.composeVoiceTwiml(alert),
      },
      "Twilio voice call started",
    );
  }

  private async twilioPost(
    accountSid: string,
    authToken: string,
    endpoint: "Messages.json" | "Calls.json",
    params: Record<string, string>,
    successDetail: string,
  ): Promise<SendResult> {
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/${endpoint}`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(params).toString(),
      },
    );
    const body = (await response.json().catch(() => null)) as {
      sid?: string;
      status?: string;
      message?: string;
      code?: number;
    } | null;
    if (!response.ok) {
      return {
        status: "failed",
        detail: "Twilio provider rejected request",
        error: body?.message ?? response.statusText,
        providerStatus: body?.code ? String(body.code) : undefined,
      };
    }
    return {
      status: "sent",
      detail: successDetail,
      providerMessageId: body?.sid,
      providerStatus: body?.status,
    };
  }

  private async sendTelegram(
    alert: SafetyAlert,
    contact: SafeContact,
  ): Promise<SendResult> {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = contact.telegramChatId || process.env.TELEGRAM_SAFE_CHAT_ID;
    if (!botToken || !chatId) {
      return {
        status: "skipped",
        detail: "Telegram bot token or chat ID is not configured",
      };
    }

    const response = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: this.composer.composeText(alert),
          disable_web_page_preview: false,
        }),
      },
    );
    const body = (await response.json().catch(() => null)) as {
      ok?: boolean;
      result?: { message_id?: number };
      description?: string;
    } | null;
    if (!response.ok || body?.ok === false) {
      return {
        status: "failed",
        detail: "Telegram provider rejected message",
        error: body?.description ?? response.statusText,
      };
    }
    return {
      status: "sent",
      detail: "Telegram message sent",
      providerMessageId: body?.result?.message_id
        ? String(body.result.message_id)
        : undefined,
    };
  }

  private async sendEmail(
    alert: SafetyAlert,
    contact: SafeContact,
  ): Promise<SendResult> {
    const to = contact.email || process.env.SAFETY_DEMO_CONTACT_EMAIL;
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_MAILER_SENDER;
    if (!to || !apiKey || !from) {
      return {
        status: "skipped",
        detail: "Resend email credentials or recipient are not configured",
      };
    }

    const message = this.composer.composeEmail(alert);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    });
    const body = (await response.json().catch(() => null)) as {
      id?: string;
      message?: string;
    } | null;
    if (!response.ok) {
      return {
        status: "failed",
        detail: "Email provider rejected message",
        error: body?.message ?? response.statusText,
      };
    }
    return {
      status: "sent",
      detail: "Email sent",
      providerMessageId: body?.id,
    };
  }
}
