export class VoicePhraseTrigger {
  private armed = false;
  private phrase = "blue umbrella";

  start(phrase = this.phrase) {
    this.phrase = phrase;
    this.armed = true;
  }

  stop() {
    this.armed = false;
  }

  simulatePhrase(spoken: string) {
    return this.armed && spoken.trim().toLowerCase() === this.phrase;
  }

  isArmed() {
    return this.armed;
  }
}
