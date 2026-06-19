export class ShortcutDeepLinkTrigger {
  parseUrl(url: string) {
    return url.startsWith("safewalk://sos") && url.includes("action=action_button");
  }

  async pollPendingNativeTrigger() {
    return null as "action_button" | null;
  }
}
