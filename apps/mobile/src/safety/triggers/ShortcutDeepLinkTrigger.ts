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
      const isSosPath =
        parsed.hostname === "sos" ||
        parsed.pathname === "/sos" ||
        parsed.pathname === "/safety/sos";
      if (parsed.protocol !== "safewalk:" || !isSosPath) return null;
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
    this.status = "not_configured";
    return null as NativeSafetyTriggerEvent | null;
  }

  getStatus() {
    return this.status;
  }
}
