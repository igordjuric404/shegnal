import { MeshEnvelope, SafetyAlert } from "../types";

export function createMeshEnvelope(
  alert: SafetyAlert,
  senderDeviceId: string,
): MeshEnvelope {
  const createdAt = new Date();
  return {
    protocolVersion: "safewalk.mesh.v1",
    id: `mesh-${alert.id}-${createdAt.getTime()}`,
    originUserId: alert.userId,
    alertId: alert.id,
    kind: alert.severity === "warning" ? "warning" : "sos",
    priority: alert.severity === "warning" ? 3 : 5,
    createdAt: createdAt.toISOString(),
    expiresAt: new Date(createdAt.getTime() + 10 * 60_000).toISOString(),
    hopLimit: 4,
    hopCount: 0,
    payload: {
      userDisplayName: alert.userDisplayName,
      lat: alert.location?.lat,
      lon: alert.location?.lon,
      accuracyMeters: alert.location?.accuracyMeters ?? undefined,
      reason: alert.reason,
      batteryPct: alert.location?.batteryPct ?? undefined,
      lastKnownLocationCreatedAt: alert.location?.createdAt,
    },
    signature: undefined,
    relayPath: [senderDeviceId],
  };
}

export function isMeshEnvelopeExpired(
  envelope: MeshEnvelope,
  now = Date.now(),
) {
  return new Date(envelope.expiresAt).getTime() <= now;
}
