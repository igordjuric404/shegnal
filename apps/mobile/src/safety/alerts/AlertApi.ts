import { safetyApiBaseUrl } from "../config";
import { MeshEnvelope, SafetyAlert, SafetyLocationPoint } from "../types";

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${safetyApiBaseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Safety API ${path} failed with ${response.status}`);
  }

  return (await response.json()) as T;
}

export const AlertApi = {
  postLocation(point: SafetyLocationPoint) {
    return postJson<{ point: SafetyLocationPoint }>("/safety/location", point);
  },
  createAlert(alert: SafetyAlert) {
    return postJson<{ alert: SafetyAlert }>("/safety/alerts", alert);
  },
  fulfillLocationRequest(requestId: string, pointId: string) {
    return postJson<{ ok: true }>(
      `/safety/location/request/${requestId}/fulfill`,
      {
        locationPointId: pointId,
      },
    );
  },
  failLocationRequest(requestId: string, failureReason: string) {
    return postJson<{ ok: true }>(
      `/safety/location/request/${requestId}/fail`,
      {
        failureReason,
      },
    );
  },
  ingestMesh(envelope: MeshEnvelope) {
    return postJson<{ alert: SafetyAlert }>("/safety/mesh/ingest", envelope);
  },
  notifyAudioStarted(alertId: string) {
    return postJson<{ ok: true }>(
      `/safety/alerts/${alertId}/audio-started`,
      {},
    );
  },
  notifyAudioEnded(alertId: string) {
    return postJson<{ ok: true }>(`/safety/alerts/${alertId}/audio-ended`, {});
  },
  uploadAudioChunk(chunk: {
    id: string;
    alertId: string;
    localUri: string;
    durationSeconds: number;
    createdAt: string;
  }) {
    return postJson<{ ok: true }>(
      `/safety/alerts/${chunk.alertId}/audio-chunks`,
      chunk,
    );
  },
};
