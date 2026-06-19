import { AlertApi } from "../alerts/AlertApi";
import { eventOutbox } from "../db/eventOutbox";
import { AudioChunk } from "../types";

export interface AudioRecordingAdapter {
  recordChunk(
    alertId: string,
    durationSeconds: number,
  ): Promise<{
    localUri: string;
    sizeBytes?: number;
  }>;
  stop(): Promise<void>;
}

class UnsupportedRecordingAdapter implements AudioRecordingAdapter {
  recordChunk(): Promise<{ localUri: string; sizeBytes?: number }> {
    return Promise.reject(
      new Error(
        "AUDIO_RECORDER_UNAVAILABLE: install expo-audio or provide a recording adapter",
      ),
    );
  }

  stop(): Promise<void> {
    return Promise.resolve();
  }
}

export class AudioRecorderFallback {
  constructor(
    private adapter: AudioRecordingAdapter = new UnsupportedRecordingAdapter(),
  ) {}

  async recordChunk(
    alertId: string,
    durationSeconds = 15,
  ): Promise<AudioChunk> {
    const id = `audio-${alertId}-${Date.now()}`;
    try {
      const recording = await this.adapter.recordChunk(
        alertId,
        durationSeconds,
      );
      const chunk: AudioChunk = {
        id,
        alertId,
        durationSeconds,
        encrypted: false,
        localUri: recording.localUri,
        status: "queued",
        createdAt: new Date().toISOString(),
      };
      eventOutbox.add({ kind: "audio", payload: chunk });
      return chunk;
    } catch (error) {
      const chunk: AudioChunk = {
        id,
        alertId,
        durationSeconds,
        encrypted: false,
        localUri: `unavailable://audio/${alertId}/${Date.now()}`,
        status: "failed",
        createdAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : String(error),
      };
      eventOutbox.add({ kind: "audio", payload: chunk });
      return chunk;
    }
  }

  async stop() {
    await this.adapter.stop();
  }

  async uploadQueuedChunks() {
    for (const record of eventOutbox.byKind("audio")) {
      if (record.payload.status !== "queued") continue;
      await AlertApi.uploadAudioChunk(record.payload);
      eventOutbox.removeById(record.payload.id);
    }
  }
}
