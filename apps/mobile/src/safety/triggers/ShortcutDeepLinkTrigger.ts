import { NativeModules, Platform } from "react-native";

export type NativeSafetyTriggerKind =
  | "action_button"
  | "app_shortcut"
  | "siri_shortcut"
  | "deep_link";

export type NativeSafetyTriggerEvent = {
  id: string;
  kind: NativeSafetyTriggerKind;
  reason: "action_button";
  createdAt: string;
  sourceDescription?: string;
};

type NativeSafetyIntentModule = {
  getPendingTrigger(): Promise<string | null | undefined>;
  clearPendingTrigger(triggerId: string): Promise<boolean>;
};

function nativeSafetyIntent(): NativeSafetyIntentModule | null {
  if (Platform.OS !== "ios") return null;
  const module = NativeModules.NativeSafetyIntent as
    | NativeSafetyIntentModule
    | undefined;
  if (
    !module ||
    typeof module.getPendingTrigger !== "function" ||
    typeof module.clearPendingTrigger !== "function"
  ) {
    return null;
  }
  return module;
}

export class ShortcutDeepLinkTrigger {
  private seenIds = new Set<string>();
  private status: "not_configured" | "listening" | "triggered" | "error" =
    "not_configured";

  constructor(
    private onTrigger: () => Promise<void> | void = () => undefined,
  ) {}

  parseUrl(url: string): NativeSafetyTriggerEvent | null {
    try {
      const parsed = new URL(url);
      const supportedProtocol =
        parsed.protocol === "safewalk:" ||
        parsed.protocol === "com.kadirmetin.locatr:";
      const isSosPath =
        parsed.hostname === "sos" ||
        parsed.pathname === "/sos" ||
        parsed.pathname === "/safety/sos";
      if (!supportedProtocol || !isSosPath) return null;
      if (parsed.searchParams.get("action") !== "action_button") return null;
      return {
        id: parsed.searchParams.get("id") || `deep-link-${Date.now()}`,
        kind: "deep_link",
        reason: "action_button",
        createdAt: new Date().toISOString(),
        sourceDescription: "Deep link fallback",
      };
    } catch {
      return null;
    }
  }

  async handleDeepLink(url: string) {
    const event = this.parseUrl(url);
    if (!event) return false;
    return this.handleTriggerEvent(event);
  }

  async handleTriggerEvent(event: NativeSafetyTriggerEvent) {
    if (event.reason !== "action_button" || !event.id) return false;
    if (this.seenIds.has(event.id)) return false;
    this.seenIds.add(event.id);
    this.status = "triggered";
    await this.onTrigger();
    return true;
  }

  async pollPendingNativeTrigger() {
    const module = nativeSafetyIntent();
    if (!module) {
      this.status = "not_configured";
      return null;
    }

    this.status = "listening";
    let raw: string | null | undefined;
    try {
      raw = await module.getPendingTrigger();
    } catch (error) {
      this.status = "error";
      throw new Error(
        `Native safety trigger read failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    const event = this.parseNativeTrigger(raw);
    if (!event) return null;

    try {
      const handled = await this.handleTriggerEvent(event);
      await module.clearPendingTrigger(event.id);
      return handled ? event : null;
    } catch (error) {
      this.status = "error";
      throw error;
    }
  }

  getStatus() {
    return this.status;
  }

  private parseNativeTrigger(
    raw: string | null | undefined,
  ): NativeSafetyTriggerEvent | null {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<NativeSafetyTriggerEvent>;
      if (parsed.reason !== "action_button") return null;
      return {
        id: parsed.id || `native-action-button-${Date.now()}`,
        kind: parsed.kind || "action_button",
        reason: "action_button",
        createdAt: parsed.createdAt || new Date().toISOString(),
        sourceDescription: parsed.sourceDescription || "iOS App Intent",
      };
    } catch {
      return {
        id: `native-action-button-${Date.now()}`,
        kind: "action_button",
        reason: "action_button",
        createdAt: new Date().toISOString(),
        sourceDescription: raw,
      };
    }
  }
}
