import { alertStateMachine } from "../alerts/AlertStateMachine";
import { TriggerReason } from "../types";
import { ShortcutDeepLinkTrigger } from "./ShortcutDeepLinkTrigger";
import { TapPatternTrigger } from "./TapPatternTrigger";
import { VoicePhraseTrigger } from "./VoicePhraseTrigger";
import { VolumeButtonTrigger } from "./VolumeButtonTrigger";
import { WatchTrigger } from "./WatchTrigger";

export class TriggerRegistry {
  readonly tapPattern = new TapPatternTrigger();
  readonly volumeButton = new VolumeButtonTrigger();
  readonly voicePhrase = new VoicePhraseTrigger();
  readonly shortcut: ShortcutDeepLinkTrigger;
  readonly watch = new WatchTrigger();
  private armed = false;
  private voicePhraseError: string | null = null;

  constructor() {
    this.shortcut = new ShortcutDeepLinkTrigger(async () => {
      await this.trigger("action_button");
    });
  }

  arm() {
    this.armed = true;
    this.voicePhraseError = null;
    void this.voicePhrase.start().catch((error: unknown) => {
      this.voicePhraseError =
        error instanceof Error ? error.message : String(error);
    });
  }

  disarm() {
    this.armed = false;
    this.voicePhrase.stop();
  }

  isArmed() {
    return this.armed;
  }

  async trigger(reason: TriggerReason) {
    if (!this.armed && this.requiresArmed(reason)) return null;
    return alertStateMachine.startSOS(reason);
  }

  private requiresArmed(reason: TriggerReason) {
    return ["tap_pattern", "volume_pattern", "voice_phrase"].includes(reason);
  }

  health() {
    return {
      armed: this.armed,
      tapPattern: "ready",
      volumeButton: "foreground demo",
      voicePhrase:
        this.voicePhraseError ?? (this.voicePhrase.isArmed() ? "armed" : "off"),
      shortcut: "deeplink ready",
      watch: "simulator ready",
    };
  }
}

export const triggerRegistry = new TriggerRegistry();
