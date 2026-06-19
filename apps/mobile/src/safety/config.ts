import { DeliveryChannel, LocationMode } from "./types";

export const locationModeIntervalsMs: Record<LocationMode, number> = {
  demo_fast: 15_000,
  sparse_normal: 5 * 60_000,
  battery_saver: 12 * 60_000,
  sos_active: 7_000,
  stationary: 15 * 60_000,
  mesh_only: 30_000,
};

export const safetyApiBaseUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL || "http://localhost:5000/api/v1";

export const demoUser = {
  id: "demo-user-ana",
  name: "Ana",
  deviceId: "ana-phone-demo",
};

export const sosChannels: DeliveryChannel[] = [
  "socket",
  "push",
  "sms",
  "telegram",
  "whatsapp",
  "voice_call",
  "email",
];

export const warningChannels: DeliveryChannel[] = [
  "socket",
  "push",
  "telegram",
  "sms",
];
