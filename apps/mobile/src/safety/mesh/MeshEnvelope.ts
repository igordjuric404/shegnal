import { MeshEnvelope, SafetyAlert } from "../types";

export function createMeshEnvelope(alert: SafetyAlert, senderDeviceId: string): MeshEnvelope {
  const createdAt = new Date().toISOString();
  return {
    id: `mesh-${alert.id}-${Date.now()}`,
    alertId: alert.id,
    senderDeviceId,
    payload: alert,
    signature: `demo-signature-${alert.id}`,
    hopCount: 0,
    hopLimit: 4,
    createdAt,
  };
}
