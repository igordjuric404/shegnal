import { SafetyAlert, SafetyLocationPoint, SafetyState } from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:5002/api/v1';
const SAFETY_BASE = `${API_BASE.replace(/\/$/, '')}/safety`;

async function post<T>(path: string, body: unknown = {}) {
  const response = await fetch(`${SAFETY_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`${path} failed with ${response.status}${text ? `: ${text}` : ''}`);
  }
  return (await response.json()) as T;
}

export async function getSafetyState() {
  const response = await fetch(`${SAFETY_BASE}/state`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Failed to load safety state: ${response.status}`);
  return (await response.json()) as SafetyState;
}

export function requestFreshLocation() {
  return post('/location/request', {
    targetUserId: 'demo-user-ana',
    requesterContactId: 'contact-mila',
  });
}

export function seedDemoRoute() {
  return post('/anomaly/seed-demo-route');
}

export function evaluatePoint(point: SafetyLocationPoint) {
  return post('/anomaly/evaluate', point);
}

export function createAlert(alert: SafetyAlert) {
  return post<{ alert: SafetyAlert }>('/alerts', alert);
}

export function ingestMesh(alert: SafetyAlert) {
  const now = new Date();
  return post<{ alert: SafetyAlert }>('/mesh/ingest', {
    protocolVersion: 'safewalk.mesh.v1',
    id: `mesh-${alert.id}-${now.getTime()}`,
    originUserId: alert.userId,
    alertId: alert.id,
    kind: alert.severity === 'warning' ? 'warning' : 'sos',
    priority: alert.severity === 'warning' ? 3 : 5,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 10 * 60_000).toISOString(),
    hopLimit: 4,
    hopCount: 1,
    relayPath: ['dashboard-demo-relay'],
    payload: {
      userDisplayName: alert.userDisplayName,
      lat: alert.location?.lat,
      lon: alert.location?.lon,
      accuracyMeters: alert.location?.accuracyMeters ?? undefined,
      reason: alert.reason,
      batteryPct: alert.location?.batteryPct ?? undefined,
      lastKnownLocationCreatedAt: alert.location?.createdAt,
    },
  });
}
