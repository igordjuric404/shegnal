import { AlertApi } from "../alerts/AlertApi";
import { safetyApiBaseUrl } from "../config";
import { AudioStreamStatus } from "../types";
import { AudioRecorderFallback } from "./AudioRecorderFallback";
import { LiveKitClient } from "./LiveKitClient";

type StartContext = { initiatedBy: "victim_sos" | "demo_sos" };

export class AudioStreamService {
  private livekit = new LiveKitClient();
  private fallback = new AudioRecorderFallback();
  private activeAlertId: string | null = null;
  private status: AudioStreamStatus = "idle";

  async startForAlert(alertId: string, context?: StartContext) {
    if (!context || !["victim_sos", "demo_sos"].includes(context.initiatedBy)) {
      this.status = "failed";
      throw new Error("Audio can start only from victim-side SOS context");
    }
    if (this.activeAlertId === alertId && this.status === "streaming") {
      return { status: "live" as const };
    }
    if (this.activeAlertId && this.activeAlertId !== alertId) {
      await this.stop();
    }

    this.activeAlertId = alertId;
    try {
      this.status = "requesting_token";
      const response = await fetch(
        `${safetyApiBaseUrl}/safety/livekit/alert/${alertId}/publisher-token`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: "demo-user-ana" }),
        },
      );
      if (!response.ok)
        throw new Error(`publisher token unavailable: ${response.status}`);
      const { roomName, token, url } = (await response.json()) as {
        roomName: string;
        token: string;
        url?: string;
      };
      this.status = "connecting";
      await this.livekit.connect(roomName, token, url);
      await this.livekit.publishMicrophone();
      this.status = "streaming";
      await AlertApi.notifyAudioStarted(alertId);
      return { status: "live" as const };
    } catch (error) {
      this.status = "recording_fallback";
      const chunk = await this.fallback.recordChunk(alertId);
      if (chunk.status === "failed") this.status = "failed";
      return {
        status:
          chunk.status === "queued" ? ("queued" as const) : ("failed" as const),
        chunk,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  async stop() {
    const alertId = this.activeAlertId;
    this.activeAlertId = null;
    await this.livekit.disconnect();
    await this.fallback.stop();
    this.status = "stopped";
    if (alertId) {
      try {
        await AlertApi.notifyAudioEnded(alertId);
      } catch {
        // Ending audio is best-effort when offline; local state already released the microphone.
      }
    }
  }

  getActiveAlertId() {
    return this.activeAlertId;
  }

  getStatus() {
    return this.status;
  }
}

export const audioStreamService = new AudioStreamService();
