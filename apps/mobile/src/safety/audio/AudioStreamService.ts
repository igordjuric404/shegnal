import { AlertApi } from "../alerts/AlertApi";
import { safetyApiBaseUrl } from "../config";
import { AudioRecorderFallback } from "./AudioRecorderFallback";
import { LiveKitClient } from "./LiveKitClient";

export class AudioStreamService {
  private livekit = new LiveKitClient();
  private fallback = new AudioRecorderFallback();
  private activeAlertId: string | null = null;

  async startForAlert(alertId: string) {
    this.activeAlertId = alertId;
    try {
      const response = await fetch(
        `${safetyApiBaseUrl}/safety/livekit/alert/${alertId}/publisher-token`,
        { method: "POST" },
      );
      if (!response.ok) throw new Error("publisher token unavailable");
      const { roomName, token } = (await response.json()) as {
        roomName: string;
        token: string;
      };
      await this.livekit.connect(roomName, token);
      await this.livekit.publishMicrophone();
      await AlertApi.notifyAudioStarted(alertId);
      return { status: "live" as const };
    } catch {
      const chunk = await this.fallback.recordChunk(alertId);
      return { status: "queued" as const, chunk };
    }
  }

  async stop() {
    this.activeAlertId = null;
    await this.livekit.disconnect();
  }

  getActiveAlertId() {
    return this.activeAlertId;
  }
}

export const audioStreamService = new AudioStreamService();
