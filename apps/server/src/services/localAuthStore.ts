import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import path from "path";

import mongoose from "mongoose";

import { RegisterDto } from "../common/interfaces/auth.interface";
import { compareValue, hashValue } from "../common/utils/bcrypt";
import {
  calculateExpirationDate,
  ONE_DAY_IN_MS,
} from "../common/utils/date-time";
import { config } from "../configs/app.config";

interface LocalUserPreferences {
  enable2FA: boolean;
  emailNotification: boolean;
  pushNotification: boolean;
  twoFactorSecret?: string;
}

export interface LocalAuthUserRecord {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  avatar?: string;
  bio?: string;
  isEmailVerified: boolean;
  devices: string[];
  userPreferences: LocalUserPreferences;
  createdAt: string;
  updatedAt: string;
}

interface LocalAuthSessionRecord {
  _id: string;
  userId: string;
  clientApp: "web" | "mobile";
  deviceId?: string;
  userAgent?: string;
  ip?: string;
  location?: string;
  lastActive: string;
  expiredAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface LocalDeviceRecord {
  _id: string;
  userId: string;
  deviceId: string;
  deviceName: string;
  deviceIcon: string;
  deviceOS: "Android" | "iOS" | "iPadOS" | "other";
  deviceManufacturer: string;
  deviceModel: string;
  isTracking: boolean;
  lastLocation?: {
    type: "Point";
    coordinates: [number, number];
    timestamp: string;
  };
  batteryLevel: number;
  devicePreferences: {
    pushNotification: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

interface LocalAuthSnapshot {
  users: LocalAuthUserRecord[];
  sessions: LocalAuthSessionRecord[];
  devices: LocalDeviceRecord[];
}

export type LocalPublicUser = Omit<LocalAuthUserRecord, "passwordHash"> & {
  id: string;
  save(): Promise<LocalPublicUser>;
  toJSON(): Omit<LocalAuthUserRecord, "passwordHash"> & { id: string };
  toObject(): Omit<LocalAuthUserRecord, "passwordHash"> & { id: string };
};

export type LocalSessionDocument = LocalAuthSessionRecord & {
  id: string;
  toObject(): LocalAuthSessionRecord & { id: string };
};

const emptySnapshot = (): LocalAuthSnapshot => ({
  users: [],
  sessions: [],
  devices: [],
});

const makeId = () => randomBytes(12).toString("hex");
const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const shouldUseLocalAuthStore = () =>
  config.NODE_ENV !== "production" &&
  mongoose.connection.readyState !== 1 &&
  process.env.SAFETY_ALLOW_MONGO_FALLBACK !== "false";

class LocalAuthStore {
  private hydrated = false;
  private users: LocalAuthUserRecord[] = [];
  private sessions: LocalAuthSessionRecord[] = [];
  private devices: LocalDeviceRecord[] = [];
  private readonly filePath =
    process.env.LOCAL_AUTH_STORE_FILE ||
    path.resolve(process.cwd(), ".local-auth-store.json");

  async load(): Promise<void> {
    if (this.hydrated) return;

    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<LocalAuthSnapshot>;
      this.users = Array.isArray(parsed.users) ? parsed.users : [];
      this.sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
      this.devices = Array.isArray(parsed.devices) ? parsed.devices : [];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        console.warn(
          "Local auth store could not be read; starting clean",
          error,
        );
      }
      const snapshot = emptySnapshot();
      this.users = snapshot.users;
      this.sessions = snapshot.sessions;
      this.devices = snapshot.devices;
    }

    this.hydrated = true;
    await this.removeExpiredSessions();
  }

  async createUser(input: RegisterDto): Promise<LocalPublicUser> {
    await this.load();
    const email = normalizeEmail(input.email);
    const existing = this.users.find((user) => user.email === email);

    if (existing) {
      throw Object.assign(new Error("User already exits"), {
        statusCode: 400,
        errorCode: "AUTH_EMAIL_ALREADY_EXISTS",
      });
    }

    const now = new Date().toISOString();
    const user: LocalAuthUserRecord = {
      _id: makeId(),
      firstName: input.firstName,
      lastName: input.lastName,
      email,
      passwordHash: await hashValue(input.password),
      isEmailVerified: true,
      devices: [],
      userPreferences: {
        enable2FA: false,
        emailNotification: true,
        pushNotification: true,
      },
      createdAt: now,
      updatedAt: now,
    };

    this.users.unshift(user);
    await this.persist();
    return this.toPublicUser(user);
  }

  async validateCredentials(
    emailInput: string,
    password: string,
  ): Promise<LocalPublicUser | null> {
    await this.load();
    const email = normalizeEmail(emailInput);
    const user = this.users.find((item) => item.email === email);
    if (!user) return null;

    const passwordValid = await compareValue(password, user.passwordHash);
    return passwordValid ? this.toPublicUser(user) : null;
  }

  async createSession(input: {
    userId: string;
    clientApp: string;
    deviceId?: string;
    userAgent?: string;
    ip?: string;
  }): Promise<LocalSessionDocument> {
    await this.load();
    const now = new Date().toISOString();
    const session: LocalAuthSessionRecord = {
      _id: makeId(),
      userId: input.userId,
      clientApp: input.clientApp === "web" ? "web" : "mobile",
      deviceId: input.deviceId,
      userAgent: input.userAgent,
      ip: input.ip,
      lastActive: now,
      expiredAt: calculateExpirationDate(
        config.JWT.REFRESH_EXPIRES_IN,
      ).toISOString(),
      createdAt: now,
      updatedAt: now,
    };

    this.sessions.unshift(session);
    await this.persist();
    return this.toSessionDocument(session);
  }

  async findUserById(userId: string): Promise<LocalPublicUser | null> {
    await this.load();
    const user = this.users.find((item) => item._id === userId);
    return user ? this.toPublicUser(user) : null;
  }

  async findSessionById(
    sessionId: string,
  ): Promise<LocalSessionDocument | null> {
    await this.load();
    const session = this.sessions.find((item) => item._id === sessionId);
    if (!session || new Date(session.expiredAt).getTime() <= Date.now()) {
      return null;
    }
    return this.toSessionDocument(session);
  }

  async getSessionUser(sessionId: string): Promise<LocalPublicUser | null> {
    const session = await this.findSessionById(sessionId);
    if (!session) return null;
    return this.findUserById(session.userId);
  }

  async listSessionsForUser(userId: string): Promise<LocalSessionDocument[]> {
    await this.load();
    return this.sessions
      .filter(
        (session) =>
          session.userId === userId &&
          session.clientApp !== "mobile" &&
          new Date(session.expiredAt).getTime() > Date.now(),
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .map((session) => this.toSessionDocument(session));
  }

  async touchSession(
    sessionId: string,
    patch: Pick<LocalAuthSessionRecord, "ip" | "location">,
  ): Promise<void> {
    await this.load();
    const session = this.sessions.find((item) => item._id === sessionId);
    if (!session) return;

    session.ip = patch.ip;
    session.location = patch.location;
    session.lastActive = new Date().toISOString();
    session.updatedAt = session.lastActive;
    await this.persist();
  }

  async refreshSessionIfNeeded(sessionId: string): Promise<{
    session: LocalSessionDocument;
    refreshed: boolean;
  } | null> {
    await this.load();
    const session = this.sessions.find((item) => item._id === sessionId);
    if (!session) return null;

    const now = Date.now();
    const expiresAt = new Date(session.expiredAt).getTime();
    if (expiresAt <= now) return null;

    const refreshed = expiresAt - now <= ONE_DAY_IN_MS;
    if (refreshed) {
      session.expiredAt = calculateExpirationDate(
        config.JWT.REFRESH_EXPIRES_IN,
      ).toISOString();
      session.updatedAt = new Date().toISOString();
      await this.persist();
    }

    return { session: this.toSessionDocument(session), refreshed };
  }

  async addDevice(input: {
    userId: string;
    deviceId: string;
    deviceName: string;
    deviceIcon: string;
    deviceOS: "Android" | "iOS" | "iPadOS" | "other";
    deviceManufacturer: string;
    deviceModel: string;
    isTracking?: boolean;
    devicePreferences: { pushNotification?: boolean };
  }): Promise<{ isNew: boolean; device: LocalDeviceRecord }> {
    await this.load();
    const user = this.users.find((item) => item._id === input.userId);
    if (!user) {
      throw Object.assign(new Error("User not found"), { statusCode: 404 });
    }

    const existing = this.devices.find(
      (device) =>
        device.userId === input.userId && device.deviceId === input.deviceId,
    );
    if (existing) return { isNew: false, device: existing };

    const now = new Date().toISOString();
    const device: LocalDeviceRecord = {
      _id: makeId(),
      userId: input.userId,
      deviceId: input.deviceId,
      deviceName: input.deviceName,
      deviceIcon: input.deviceIcon,
      deviceOS: input.deviceOS,
      deviceManufacturer: input.deviceManufacturer,
      deviceModel: input.deviceModel,
      isTracking: input.isTracking ?? false,
      batteryLevel: 0,
      devicePreferences: {
        pushNotification: input.devicePreferences.pushNotification ?? true,
      },
      createdAt: now,
      updatedAt: now,
    };

    this.devices.unshift(device);
    if (!user.devices.includes(device._id)) user.devices.push(device._id);
    user.updatedAt = now;
    await this.persist();
    return { isNew: true, device };
  }

  async findDevice(
    userId: string,
    deviceId: string,
  ): Promise<LocalDeviceRecord | null> {
    await this.load();
    return (
      this.devices.find(
        (device) => device.userId === userId && device.deviceId === deviceId,
      ) ?? null
    );
  }

  async updateDevice(
    userId: string,
    deviceId: string,
    patch: Pick<LocalDeviceRecord, "deviceName" | "deviceIcon">,
  ): Promise<LocalDeviceRecord | null> {
    await this.load();
    const device = this.devices.find(
      (item) => item.userId === userId && item.deviceId === deviceId,
    );
    if (!device) return null;

    device.deviceName = patch.deviceName;
    device.deviceIcon = patch.deviceIcon;
    device.updatedAt = new Date().toISOString();
    await this.persist();
    return device;
  }

  async listDevicesForUser(userId: string): Promise<LocalDeviceRecord[]> {
    await this.load();
    return this.devices.filter((device) => device.userId === userId);
  }

  async deleteDevice(
    userId: string,
    deviceId: string,
  ): Promise<LocalDeviceRecord | null> {
    await this.load();
    const index = this.devices.findIndex(
      (device) => device.userId === userId && device.deviceId === deviceId,
    );
    if (index < 0) return null;

    const [deleted] = this.devices.splice(index, 1);
    const user = this.users.find((item) => item._id === userId);
    if (user) {
      user.devices = user.devices.filter((id) => id !== deleted._id);
      user.updatedAt = new Date().toISOString();
    }
    this.sessions = this.sessions.filter(
      (session) =>
        !(
          session.userId === userId &&
          session.deviceId === deviceId &&
          session.clientApp === "mobile"
        ),
    );
    await this.persist();
    return deleted;
  }

  async toggleDevicePushPreference(
    userId: string,
    deviceId: string,
  ): Promise<LocalDeviceRecord | null> {
    await this.load();
    const device = this.devices.find(
      (item) => item.userId === userId && item.deviceId === deviceId,
    );
    if (!device) return null;

    device.devicePreferences.pushNotification =
      !device.devicePreferences.pushNotification;
    device.updatedAt = new Date().toISOString();
    await this.persist();
    return device;
  }

  async deleteSession(sessionId: string): Promise<LocalSessionDocument | null> {
    await this.load();
    const index = this.sessions.findIndex((item) => item._id === sessionId);
    if (index < 0) return null;

    const [deleted] = this.sessions.splice(index, 1);
    await this.persist();
    return this.toSessionDocument(deleted);
  }

  async deleteSessionsForUser(userId: string): Promise<void> {
    await this.load();
    this.sessions = this.sessions.filter(
      (session) => session.userId !== userId,
    );
    await this.persist();
  }

  private async removeExpiredSessions(): Promise<void> {
    const now = Date.now();
    const nextSessions = this.sessions.filter(
      (session) => new Date(session.expiredAt).getTime() > now,
    );
    if (nextSessions.length !== this.sessions.length) {
      this.sessions = nextSessions;
      await this.persist();
    }
  }

  private async persist(): Promise<void> {
    if (!this.hydrated) return;
    await fs.writeFile(
      this.filePath,
      `${JSON.stringify(
        {
          users: this.users,
          sessions: this.sessions,
          devices: this.devices,
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
  }

  private toPublicUser(user: LocalAuthUserRecord): LocalPublicUser {
    const publicSnapshot = () => ({
      _id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      avatar: user.avatar,
      bio: user.bio,
      isEmailVerified: user.isEmailVerified,
      devices: user.devices,
      userPreferences: user.userPreferences,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      id: user._id,
    });

    const publicUser = {
      ...publicSnapshot(),
      id: user._id,
      save: async () => {
        user.firstName = publicUser.firstName;
        user.lastName = publicUser.lastName;
        user.avatar = publicUser.avatar;
        user.bio = publicUser.bio;
        user.userPreferences = publicUser.userPreferences;
        user.updatedAt = new Date().toISOString();
        publicUser.updatedAt = user.updatedAt;
        await this.persist();
        return publicUser;
      },
      toJSON: publicSnapshot,
      toObject: publicSnapshot,
    };

    return publicUser;
  }

  private toSessionDocument(
    session: LocalAuthSessionRecord,
  ): LocalSessionDocument {
    return {
      ...session,
      id: session._id,
      toObject: () => ({ ...session, id: session._id }),
    };
  }
}

export const localAuthStore = new LocalAuthStore();
