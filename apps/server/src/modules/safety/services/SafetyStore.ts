import { promises as fs } from "fs";
import path from "path";

import {
  AudioAccessLog,
  AudioChunk,
  LocationRequestRecord,
  MeshEnvelope,
  RouteProfile,
  SafeContact,
  SafetyAlert,
  SafetyLocationPoint,
  SafetySnapshot,
} from "../safety.types";

const demoUserId = process.env.SAFETY_DEMO_USER_ID || "demo-user-ana";
const demoContactId = process.env.SAFETY_DEMO_CONTACT_ID || "contact-mila";

function defaultSafeContacts(): SafeContact[] {
  return [
    {
      id: demoContactId,
      userId: demoUserId,
      name: process.env.SAFETY_DEMO_CONTACT_NAME || "Mila",
      phone:
        process.env.TWILIO_SAFE_CONTACT_NUMBER ||
        process.env.SAFETY_DEMO_CONTACT_PHONE ||
        undefined,
      email: process.env.SAFETY_DEMO_CONTACT_EMAIL || undefined,
      telegramChatId:
        process.env.TELEGRAM_SAFE_CHAT_ID ||
        process.env.SAFETY_DEMO_CONTACT_TELEGRAM_CHAT_ID ||
        undefined,
      whatsapp:
        process.env.WHATSAPP_TO ||
        process.env.SAFETY_DEMO_CONTACT_WHATSAPP ||
        undefined,
      pushToken:
        process.env.EXPO_SAFE_CONTACT_PUSH_TOKEN ||
        process.env.SAFETY_DEMO_CONTACT_PUSH_TOKEN ||
        undefined,
      channels: [
        "socket",
        "push",
        "sms",
        "telegram",
        "whatsapp",
        "voice_call",
        "email",
      ],
      permissions: {
        canReceiveWarnings: true,
        canReceiveSOS: true,
        canRequestLocation: true,
        canAccessLiveAudioDuringSOS: true,
      },
    },
  ];
}

function defaultSnapshot(): SafetySnapshot {
  return {
    locations: [],
    latestLocation: null,
    alerts: [],
    requests: [],
    routeProfile: null,
    meshEnvelopes: [],
    safeContacts: defaultSafeContacts(),
    audioChunks: [],
    audioAccessLogs: [],
  };
}

class SafetyStore {
  locations: SafetyLocationPoint[] = [];
  alerts: SafetyAlert[] = [];
  requests: LocationRequestRecord[] = [];
  meshEnvelopes: MeshEnvelope[] = [];
  safeContacts: SafeContact[] = [];
  audioChunks: AudioChunk[] = [];
  audioAccessLogs: AudioAccessLog[] = [];
  routeProfile: RouteProfile | null = null;

  private hydrated = false;
  private readonly filePath =
    process.env.SAFETY_STORE_FILE ||
    path.resolve(process.cwd(), ".safety-store.json");

  async load(): Promise<void> {
    if (this.hydrated) return;

    const defaults = defaultSnapshot();
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<SafetySnapshot>;
      this.locations = parsed.locations ?? defaults.locations;
      this.alerts = parsed.alerts ?? defaults.alerts;
      this.requests = parsed.requests ?? defaults.requests;
      this.meshEnvelopes = parsed.meshEnvelopes ?? defaults.meshEnvelopes;
      this.safeContacts =
        parsed.safeContacts && parsed.safeContacts.length > 0
          ? parsed.safeContacts
          : defaults.safeContacts;
      this.audioChunks = parsed.audioChunks ?? defaults.audioChunks;
      this.audioAccessLogs = parsed.audioAccessLogs ?? defaults.audioAccessLogs;
      this.routeProfile = parsed.routeProfile ?? defaults.routeProfile;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        console.warn("Safety store could not be read; starting clean", error);
      }
      this.locations = defaults.locations;
      this.alerts = defaults.alerts;
      this.requests = defaults.requests;
      this.meshEnvelopes = defaults.meshEnvelopes;
      this.safeContacts = defaults.safeContacts;
      this.audioChunks = defaults.audioChunks;
      this.audioAccessLogs = defaults.audioAccessLogs;
      this.routeProfile = defaults.routeProfile;
    }

    this.hydrated = true;
  }

  async resetForTests(snapshot: Partial<SafetySnapshot> = {}): Promise<void> {
    const defaults = defaultSnapshot();
    this.locations = snapshot.locations ?? defaults.locations;
    this.alerts = snapshot.alerts ?? defaults.alerts;
    this.requests = snapshot.requests ?? defaults.requests;
    this.meshEnvelopes = snapshot.meshEnvelopes ?? defaults.meshEnvelopes;
    this.safeContacts = snapshot.safeContacts ?? defaults.safeContacts;
    this.audioChunks = snapshot.audioChunks ?? defaults.audioChunks;
    this.audioAccessLogs = snapshot.audioAccessLogs ?? defaults.audioAccessLogs;
    this.routeProfile = snapshot.routeProfile ?? defaults.routeProfile;
    this.hydrated = true;
    await this.persist();
  }

  async persist(): Promise<void> {
    if (!this.hydrated) return;

    await fs.writeFile(
      this.filePath,
      `${JSON.stringify(this.snapshot(), null, 2)}\n`,
      "utf8",
    );
  }

  snapshot(): SafetySnapshot {
    return {
      locations: this.locations,
      latestLocation: this.latestLocation(),
      alerts: this.alerts,
      requests: this.requests,
      routeProfile: this.routeProfile,
      meshEnvelopes: this.meshEnvelopes,
      safeContacts: this.safeContacts,
      audioChunks: this.audioChunks,
      audioAccessLogs: this.audioAccessLogs,
    };
  }

  latestLocation(userId = demoUserId) {
    return (
      this.locations
        .filter((location) => location.userId === userId)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )[0] ?? null
    );
  }

  async saveLocation(point: SafetyLocationPoint): Promise<SafetyLocationPoint> {
    await this.load();
    const existingIndex = this.locations.findIndex(
      (item) => item.userId === point.userId && item.id === point.id,
    );
    const uploadedPoint = {
      ...point,
      uploadedAt: point.uploadedAt ?? new Date().toISOString(),
    };

    if (existingIndex >= 0) {
      this.locations[existingIndex] = uploadedPoint;
    } else {
      this.locations.unshift(uploadedPoint);
    }
    this.locations = this.locations.slice(0, 500);
    await this.persist();
    return uploadedPoint;
  }

  async upsertAlert(alert: SafetyAlert): Promise<SafetyAlert> {
    await this.load();
    const existingIndex = this.alerts.findIndex((item) => item.id === alert.id);
    if (existingIndex >= 0) {
      this.alerts[existingIndex] = alert;
    } else {
      this.alerts.unshift(alert);
    }
    this.alerts = this.alerts.slice(0, 200);
    await this.persist();
    return alert;
  }

  findAlert(alertId: string): SafetyAlert | null {
    return this.alerts.find((item) => item.id === alertId) ?? null;
  }

  findSafeContact(userId: string, contactId: string): SafeContact | null {
    return (
      this.safeContacts.find(
        (contact) => contact.userId === userId && contact.id === contactId,
      ) ?? null
    );
  }

  getSafeContactsForAlert(alert: SafetyAlert): SafeContact[] {
    return this.safeContacts.filter((contact) => {
      if (contact.userId !== alert.userId) return false;
      return alert.severity === "warning"
        ? contact.permissions.canReceiveWarnings
        : contact.permissions.canReceiveSOS;
    });
  }

  async upsertLocationRequest(
    request: LocationRequestRecord,
  ): Promise<LocationRequestRecord> {
    await this.load();
    const existingIndex = this.requests.findIndex(
      (item) => item.id === request.id,
    );
    if (existingIndex >= 0) {
      this.requests[existingIndex] = request;
    } else {
      this.requests.unshift(request);
    }
    this.requests = this.requests.slice(0, 200);
    await this.persist();
    return request;
  }

  findLocationRequest(requestId: string): LocationRequestRecord | null {
    return this.requests.find((item) => item.id === requestId) ?? null;
  }

  async saveMeshEnvelope(envelope: MeshEnvelope): Promise<{
    envelope: MeshEnvelope;
    duplicate: boolean;
  }> {
    await this.load();
    const duplicate = this.meshEnvelopes.some(
      (item) => item.id === envelope.id,
    );
    if (!duplicate) {
      this.meshEnvelopes.unshift(envelope);
      this.meshEnvelopes = this.meshEnvelopes.slice(0, 200);
      await this.persist();
    }
    return { envelope, duplicate };
  }

  async saveAudioChunk(chunk: AudioChunk): Promise<AudioChunk> {
    await this.load();
    const existingIndex = this.audioChunks.findIndex(
      (item) => item.id === chunk.id,
    );
    if (existingIndex >= 0) {
      this.audioChunks[existingIndex] = chunk;
    } else {
      this.audioChunks.unshift(chunk);
    }
    await this.persist();
    return chunk;
  }

  async logAudioAccess(log: AudioAccessLog): Promise<AudioAccessLog> {
    await this.load();
    this.audioAccessLogs.unshift(log);
    this.audioAccessLogs = this.audioAccessLogs.slice(0, 500);
    await this.persist();
    return log;
  }
}

export const safetyStore = new SafetyStore();
