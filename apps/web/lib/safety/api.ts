import { SafetyAlert, SafetyState } from './types';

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

export type FreshLocationRequestInput = {
  targetUserId: string;
  requesterContactId: string;
  requesterUserId?: string;
};

export type LiveKitSubscriberToken = {
  roomName: string;
  token: string;
  grant: {
    roomJoin: boolean;
    room: string;
    canPublish: boolean;
    canSubscribe: boolean;
    canPublishData: boolean;
  };
  url?: string;
};

export async function getSafetyState() {
  const response = await fetch(`${SAFETY_BASE}/state`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Failed to load safety state: ${response.status}`);
  return (await response.json()) as SafetyState;
}

export function requestFreshLocation(input: FreshLocationRequestInput) {
  return post<{
    ok: true;
    request: SafetyState['requests'][number];
    lastKnownLocation: SafetyState['latestLocation'];
  }>('/location/request', input);
}

export function acknowledgeAlert(alertId: string) {
  return post<{ alert: SafetyAlert }>(`/alerts/${encodeURIComponent(alertId)}/ack`);
}

export function resolveAlert(alertId: string) {
  return post<{ alert: SafetyAlert }>(`/alerts/${encodeURIComponent(alertId)}/resolve`);
}

export function expireLocationRequests() {
  return post<{ ok: true; expired: SafetyState['requests'] }>('/location/request/expire');
}

export function requestSubscriberToken(alertId: string, contactId: string) {
  return post<LiveKitSubscriberToken>(`/livekit/alert/${encodeURIComponent(alertId)}/subscriber-token`, {
    contactId,
  });
}
