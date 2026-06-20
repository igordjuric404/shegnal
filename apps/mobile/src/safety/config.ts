import { DeliveryChannel, LocationMode, SafeContact } from "./types";

export const locationModeIntervalsMs: Record<LocationMode, number | null> = {
  demo_fast: 15_000,
  sparse_normal: 5 * 60_000,
  battery_saver: 15 * 60_000,
  sos_active: 10_000,
  stationary: 30 * 60_000,
  mesh_only: null,
  stopped: null,
};

export const safetyApiBaseUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL || "http://localhost:5002/api/v1";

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

export const safeContacts: SafeContact[] = [
  {
    id: process.env.EXPO_PUBLIC_SAFETY_CONTACT_ID || "contact-mila",
    userId: demoUser.id,
    name: process.env.EXPO_PUBLIC_SAFETY_CONTACT_NAME || "Mila",
    phone:
      process.env.EXPO_PUBLIC_SAFETY_CONTACT_PHONE ||
      process.env.EXPO_PUBLIC_TWILIO_SAFE_CONTACT_NUMBER ||
      undefined,
    email: process.env.EXPO_PUBLIC_SAFETY_CONTACT_EMAIL || undefined,
    telegramChatId:
      process.env.EXPO_PUBLIC_SAFETY_CONTACT_TELEGRAM_CHAT_ID || undefined,
    whatsapp: process.env.EXPO_PUBLIC_SAFETY_CONTACT_WHATSAPP || undefined,
    channels: sosChannels,
    permissions: {
      canReceiveWarnings: true,
      canReceiveSOS: true,
      canRequestLocation: true,
      canAccessLiveAudioDuringSOS: true,
    },
  },
];

export function configuredSafeContactPhones() {
  return safeContacts
    .map((contact) => contact.phone?.trim())
    .filter((phone): phone is string => Boolean(phone));
}
