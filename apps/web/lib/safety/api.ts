import { DeliveryAttempt, RouteProfile, SafetyAlert, SafetyLocationPoint, SafetyState } from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL;

const channels: DeliveryAttempt['channel'][] = [
  'socket',
  'push',
  'sms',
  'telegram',
  'whatsapp',
  'voice_call',
  'email',
];

const demoRouteProfile: RouteProfile = {
  id: 'demo-route-home-university',
  label: 'Home to evening class',
  routeLine: [
    { lat: 44.8119, lon: 20.4633 },
    { lat: 44.8134, lon: 20.4651 },
    { lat: 44.815, lon: 20.4672 },
    { lat: 44.8171, lon: 20.4691 },
  ],
  anchors: [
    { label: 'Home', lat: 44.8119, lon: 20.4633 },
    { label: 'Tram stop', lat: 44.815, lon: 20.4672 },
    { label: 'Campus gate', lat: 44.8171, lon: 20.4691 },
  ],
};

const initialLocation: SafetyLocationPoint = {
  id: 'demo-initial-point',
  lat: 44.815,
  lon: 20.4672,
  accuracyMeters: 18,
  batteryPct: 76,
  networkState: 'online',
  source: 'sparse_normal',
  createdAt: new Date().toISOString(),
};

let localState: SafetyState = {
  locations: [initialLocation],
  latestLocation: initialLocation,
  alerts: [],
  routeProfile: demoRouteProfile,
  meshEnvelopes: [],
};

function cloneState() {
  return structuredClone(localState);
}

function addLocation(point: SafetyLocationPoint) {
  localState = {
    ...localState,
    latestLocation: point,
    locations: [point, ...localState.locations].slice(0, 20),
  };
}

function createDeliveryAttempts(alert: SafetyAlert) {
  const now = new Date().toISOString();
  const baseAttempts = channels.map((channel) => ({
    id: `${alert.id}-${channel}`,
    channel,
    status: channel === 'socket' || channel === 'push' ? 'delivered' : 'sent',
    detail:
      channel === 'voice_call'
        ? `Voice call queued with alert ${alert.id}`
        : `${channel} sent with map, battery, audio, acknowledge links`,
    updatedAt: now,
  })) satisfies DeliveryAttempt[];

  if (alert.sourceTransport !== 'mesh') return baseAttempts;

  return [
    ...baseAttempts,
    {
      id: `${alert.id}-mesh`,
      channel: 'mesh',
      status: 'delivered',
      detail: 'Delivered via mesh relay',
      updatedAt: now,
    },
  ] satisfies DeliveryAttempt[];
}

function upsertAlert(alert: SafetyAlert) {
  const nextAlert = {
    ...alert,
    deliveryAttempts: alert.deliveryAttempts.length ? alert.deliveryAttempts : createDeliveryAttempts(alert),
  };

  localState = {
    ...localState,
    alerts: [nextAlert, ...localState.alerts.filter((item) => item.id !== alert.id)].slice(0, 10),
  };

  return nextAlert;
}

function localPost<T>(path: string, body: unknown = {}) {
  if (path === '/safety/location/request') {
    addLocation({
      id: `fresh-${Date.now()}`,
      lat: 44.8153,
      lon: 20.4675,
      accuracyMeters: 14,
      batteryPct: 74,
      networkState: 'online',
      source: 'fresh_request',
      createdAt: new Date().toISOString(),
    });
    return Promise.resolve({ ok: true, point: localState.latestLocation } as T);
  }

  if (path === '/safety/anomaly/seed-demo-route') {
    localState = { ...localState, routeProfile: demoRouteProfile };
    return Promise.resolve({ routeProfile: demoRouteProfile } as T);
  }

  if (path === '/safety/anomaly/evaluate') {
    const point = body as SafetyLocationPoint;
    addLocation(point);
    if (point.source.includes('deviation')) {
      upsertAlert({
        id: `warning-${Date.now()}`,
        severity: 'warning',
        status: 'warning',
        reason: 'route_deviation',
        location: point,
        sourceTransport: 'backend',
        createdAt: new Date().toISOString(),
        deliveryAttempts: [
          'socket',
          'push',
          'telegram',
          'sms',
        ].map((channel) => ({
          id: `warning-${channel}-${Date.now()}`,
          channel: channel as DeliveryAttempt['channel'],
          status: 'sent',
          detail: 'Non-SOS warning notification sent',
          updatedAt: new Date().toISOString(),
        })),
      });
    }
    return Promise.resolve({ point, state: cloneState() } as T);
  }

  if (path === '/safety/alerts') {
    const alert = upsertAlert(body as SafetyAlert);
    return Promise.resolve({ alert } as T);
  }

  if (path === '/safety/mesh/ingest') {
    const envelope = body as {
      id: string;
      senderDeviceId: string;
      createdAt: string;
      payload: SafetyAlert;
    };
    localState = {
      ...localState,
      meshEnvelopes: [
        { id: envelope.id, senderDeviceId: envelope.senderDeviceId, createdAt: envelope.createdAt },
        ...localState.meshEnvelopes,
      ].slice(0, 10),
    };
    const alert = upsertAlert({ ...envelope.payload, sourceTransport: 'mesh' });
    return Promise.resolve({ alert } as T);
  }

  return Promise.resolve({ ok: true } as T);
}

async function post<T>(path: string, body: unknown = {}) {
  if (!API_BASE) return localPost<T>(path, body);

  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${path} failed with ${response.status}`);
  return (await response.json()) as T;
}

export async function getSafetyState() {
  if (!API_BASE) return cloneState();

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
