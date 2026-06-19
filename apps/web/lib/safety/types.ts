export type AlertSeverity = 'warning' | 'sos';
export type AlertStatus = 'idle' | 'warning' | 'sos_active' | 'resolved';

export type DeliveryChannel =
  | 'socket'
  | 'push'
  | 'sms'
  | 'telegram'
  | 'whatsapp'
  | 'voice_call'
  | 'email'
  | 'mesh';

export interface SafetyLocationPoint {
  id: string;
  lat: number;
  lon: number;
  accuracyMeters?: number | null;
  batteryPct?: number | null;
  networkState: 'online' | 'offline' | 'mesh_only' | 'unknown';
  source: string;
  createdAt: string;
}

export interface DeliveryAttempt {
  id: string;
  channel: DeliveryChannel;
  status: 'pending' | 'sent' | 'delivered' | 'failed' | 'queued';
  detail: string;
  updatedAt: string;
}

export interface SafetyAlert {
  id: string;
  severity: AlertSeverity;
  status: AlertStatus;
  reason: string;
  location?: SafetyLocationPoint;
  sourceTransport: 'backend' | 'mesh' | 'local';
  createdAt: string;
  resolvedAt?: string;
  deliveryAttempts: DeliveryAttempt[];
}

export interface RouteProfile {
  id: string;
  label: string;
  routeLine: Array<{ lat: number; lon: number }>;
  anchors: Array<{ label: string; lat: number; lon: number }>;
}

export interface SafetyState {
  locations: SafetyLocationPoint[];
  latestLocation: SafetyLocationPoint | null;
  alerts: SafetyAlert[];
  routeProfile: RouteProfile | null;
  meshEnvelopes: Array<{ id: string; senderDeviceId: string; createdAt: string }>;
}
