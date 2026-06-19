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
  readonly shortcut = new ShortcutDeepLinkTrigger();
  readonly watch = new WatchTrigger();
  private armed = false;

  arm() {
    this.armed = true;
    this.voicePhrase.start();
  }

  disarm() {
    this.armed = false;
    this.voicePhrase.stop();
  }

  isArmed() {
    return this.armed;
  }

  async trigger(reason: TriggerReason) {
    if (!this.armed && reason !== "hidden_panel" && reason !== "demo")
      return null;
    return alertStateMachine.startSOS(reason);
  }

  health() {
    return {
      armed: this.armed,
      tapPattern: "ready",
      volumeButton: "foreground demo",
      voicePhrase: this.voicePhrase.isArmed() ? "armed" : "off",
      shortcut: "deeplink ready",
      watch: "simulator ready",
    };
  }
}

export const triggerRegistry = new TriggerRegistry();
