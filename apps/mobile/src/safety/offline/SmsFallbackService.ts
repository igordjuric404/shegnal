import { NativeModules, Platform } from "react-native";

import { SafetyLocationPoint, TriggerReason } from "../types";

export type SmsFallbackStatus =
  | "direct_sms_sent"
  | "composer_opened"
  | "unavailable"
  | "failed";

export type SmsFallbackResult = {
  status: SmsFallbackStatus;
  detail: string;
};

type ExpoSmsModule = {
  isAvailableAsync(): Promise<boolean>;
  sendSMSAsync(
    recipients: string[],
    message: string,
  ): Promise<{ result?: string }>;
};

async function loadExpoSms(): Promise<ExpoSmsModule | null> {
  try {
    const dynamicImport = new Function(
      "specifier",
      "return import(specifier)",
    ) as (specifier: string) => Promise<ExpoSmsModule>;
    return await dynamicImport("expo-sms");
  } catch {
    return null;
  }
}

export class SmsFallbackService {
  async sendOfflineSos(input: {
    safeContactPhones: string[];
    userDisplayName: string;
    alertId: string;
    location?: SafetyLocationPoint | null;
    reason: TriggerReason;
  }): Promise<SmsFallbackResult> {
    const recipients = input.safeContactPhones.filter(Boolean);
    if (recipients.length === 0) {
      return {
        status: "unavailable",
        detail: "No safe-contact phone numbers configured",
      };
    }

    const message = this.composeMessage(input);
    if (Platform.OS === "android" && NativeModules.DirectSms?.sendSms) {
      try {
        for (const phone of recipients) {
          await NativeModules.DirectSms.sendSms(phone, message);
        }
        return {
          status: "direct_sms_sent",
          detail: "Android direct SMS accepted by native module",
        };
      } catch {
        // Fall through to composer.
      }
    }

    const sms = await loadExpoSms();
    if (!sms) {
      return {
        status: "unavailable",
        detail: "expo-sms is not installed in this build",
      };
    }
    try {
      const available = await sms.isAvailableAsync();
      if (!available) {
        return {
          status: "unavailable",
          detail: "System SMS composer is unavailable",
        };
      }
      await sms.sendSMSAsync(recipients, message);
      return {
        status: "composer_opened",
        detail: "System SMS composer opened for user confirmation",
      };
    } catch (error) {
      return {
        status: "failed",
        detail: error instanceof Error ? error.message : String(error),
      };
    }
  }

  composeMessage(input: {
    userDisplayName: string;
    alertId: string;
    location?: SafetyLocationPoint | null;
    reason: TriggerReason;
  }) {
    const location = input.location
      ? `https://maps.google.com/?q=${input.location.lat},${input.location.lon}`
      : "Location unavailable";
    const accuracy = input.location?.accuracyMeters
      ? ` Accuracy: ${Math.round(input.location.accuracyMeters)}m.`
      : "";
    return `SOS from ${input.userDisplayName}. Reason: ${input.reason.replaceAll("_", " ")}. Last location: ${location}.${accuracy} Time: ${new Date().toISOString()}. Alert ID: ${input.alertId}`.slice(
      0,
      480,
    );
  }
}
