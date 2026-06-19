import { SafetyAlert, SafetyLocationPoint, SafetyState } from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

async function post<T>(path: string, body: unknown = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${path} failed with ${response.status}`);
  return (await response.json()) as T;
}

export async function getSafetyState() {
  const response = await fetch(`${API_BASE}/safety/state`, { cache: 'no-store' });
  if (!response.ok) throw new Error('Failed to load safety state');
  return (await response.json()) as SafetyState;
}

export function requestFreshLocation() {
  return post('/safety/location/request', {
    targetUserId: 'demo-user-ana',
    requesterContactId: 'contact-mila',
  });
}

export function seedDemoRoute() {
  return post('/safety/anomaly/seed-demo-route');
}

export function evaluatePoint(point: SafetyLocationPoint) {
  return post('/safety/anomaly/evaluate', point);
}

export function createAlert(alert: SafetyAlert) {
  return post<{ alert: SafetyAlert }>('/safety/alerts', alert);
}

export function ingestMesh(alert: SafetyAlert) {
  return post<{ alert: SafetyAlert }>('/safety/mesh/ingest', {
    id: `mesh-${alert.id}-${Date.now()}`,
    alertId: alert.id,
    senderDeviceId: 'relay-device-b',
    payload: alert,
    signature: `demo-signature-${alert.id}`,
    hopCount: 1,
    hopLimit: 4,
    createdAt: new Date().toISOString(),
  });
}
