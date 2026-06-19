import crypto from "crypto";

import { AudioAccessLog, SafeContact, SafetyAlert } from "../safety.types";
import { safetyStore } from "./SafetyStore";

interface LiveKitGrant {
  roomJoin: boolean;
  room: string;
  canPublish: boolean;
  canSubscribe: boolean;
  canPublishData: boolean;
}

interface TokenResponse {
  roomName: string;
  token: string;
  grant: LiveKitGrant;
  url?: string;
}

function base64Url(input: Buffer | string) {
  return Buffer.from(input)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function signHs256(payload: Record<string, unknown>, secret: string) {
  const header = { alg: "HS256", typ: "JWT" };
  const encodedHeader = base64Url(JSON.stringify(header));
  const encodedPayload = base64Url(JSON.stringify(payload));
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest();
  return `${encodedHeader}.${encodedPayload}.${base64Url(signature)}`;
}

export class LiveKitTokenService {
  private readonly roomPrefix = process.env.SAFETY_AUDIO_ROOM_PREFIX || "sos";

  getAudioRoomName(alertId: string) {
    return `${this.roomPrefix}_${alertId}`;
  }

  async createPublisherToken(
    alert: SafetyAlert | null,
    requesterUserId: string,
  ): Promise<TokenResponse> {
    if (!alert)
      throw Object.assign(new Error("ALERT_NOT_FOUND"), { status: 404 });
    if (alert.userId !== requesterUserId) {
      throw Object.assign(new Error("PUBLISHER_NOT_OWNER"), { status: 403 });
    }
    if (alert.severity !== "sos" || alert.status !== "sos_active") {
      throw Object.assign(new Error("SOS_NOT_ACTIVE"), { status: 409 });
    }
    const grant = {
      roomJoin: true,
      room: this.getAudioRoomName(alert.id),
      canPublish: true,
      canSubscribe: false,
      canPublishData: true,
    };
    return this.createToken({
      identity: `victim_audio_${alert.userId}_${alert.id}`,
      name: alert.userDisplayName,
      grant,
    });
  }

  async createSubscriberToken(
    alert: SafetyAlert | null,
    contact: SafeContact | null,
  ): Promise<TokenResponse> {
    if (!alert) {
      await this.logDenied("unknown", contact, "ALERT_NOT_FOUND");
      throw Object.assign(new Error("ALERT_NOT_FOUND"), { status: 404 });
    }
    if (!contact || contact.userId !== alert.userId) {
      await this.logDenied(alert.id, contact, "AUDIO_NOT_ALLOWED");
      throw Object.assign(new Error("AUDIO_NOT_ALLOWED"), { status: 403 });
    }
    if (!contact.permissions.canAccessLiveAudioDuringSOS) {
      await this.logDenied(
        alert.id,
        contact,
        "CONTACT_AUDIO_PERMISSION_DENIED",
      );
      throw Object.assign(new Error("AUDIO_NOT_ALLOWED"), { status: 403 });
    }
    if (alert.severity !== "sos" || alert.status !== "sos_active") {
      await this.logDenied(alert.id, contact, "SOS_NOT_ACTIVE");
      throw Object.assign(new Error("SOS_NOT_ACTIVE"), { status: 409 });
    }
    if (
      alert.audioStatus !== "streaming" &&
      process.env.SAFETY_AUDIO_ALLOW_WAITING_ROOM !== "true"
    ) {
      await this.logDenied(alert.id, contact, "AUDIO_NOT_STARTED");
      throw Object.assign(new Error("AUDIO_NOT_STARTED"), { status: 409 });
    }

    const grant = {
      roomJoin: true,
      room: this.getAudioRoomName(alert.id),
      canPublish: false,
      canSubscribe: true,
      canPublishData: false,
    };
    const token = await this.createToken({
      identity: `safe_contact_${contact.id}_${alert.id}`,
      name: contact.name,
      grant,
    });
    await this.log({
      alertId: alert.id,
      contactId: contact.id,
      userId: alert.userId,
      action: "subscriber_token_issued",
    });
    return token;
  }

  private createToken(input: {
    identity: string;
    name: string;
    grant: LiveKitGrant;
  }): TokenResponse {
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    if (!apiKey || !apiSecret) {
      throw Object.assign(new Error("LIVEKIT_NOT_CONFIGURED"), { status: 503 });
    }

    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: apiKey,
      sub: input.identity,
      name: input.name,
      nbf: now - 10,
      exp: now + 10 * 60,
      video: input.grant,
    };
    return {
      roomName: input.grant.room,
      token: signHs256(payload, apiSecret),
      grant: input.grant,
      url: process.env.LIVEKIT_URL,
    };
  }

  private async logDenied(
    alertId: string,
    contact: SafeContact | null,
    reason: string,
  ) {
    await this.log({
      alertId,
      contactId: contact?.id,
      userId: contact?.userId ?? "unknown",
      action: "subscriber_denied",
      reason,
    });
  }

  private async log(input: Omit<AudioAccessLog, "id" | "createdAt">) {
    await safetyStore.logAudioAccess({
      ...input,
      id: `audio-access-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: new Date().toISOString(),
    });
  }
}
