import { eventOutbox } from "../db/eventOutbox";
import { AudioChunk } from "../types";

export class AudioRecorderFallback {
  async recordChunk(alertId: string, durationSeconds = 15): Promise<AudioChunk> {
    const chunk: AudioChunk = {
      id: `audio-${alertId}-${Date.now()}`,
      alertId,
      durationSeconds,
      encrypted: true,
      localUri: `queued://audio/${alertId}/${Date.now()}.aac`,
      createdAt: new Date().toISOString(),
    };
    eventOutbox.add({ kind: "audio", payload: chunk });
    return chunk;
  }
}
