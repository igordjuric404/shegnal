export type AlertSeverity = 'warning' | 'sos';
export type AlertStatus = 'idle' | 'warning' | 'sos_active' | 'resolved' | 'cancelled';
export type AudioStreamStatus =
  | 'idle'
  | 'requesting_permission'
  | 'requesting_token'
  | 'connecting'
  | 'streaming'
  | 'recording_fallback'
  | 'uploading_chunks'
  | 'stopped'
  | 'failed';

export type DeliveryChannel =
  | 'socket'
  | 'push'
  | 'sms'
  | 'telegram'
  | 'whatsapp'
  | 'voice_call'
  | 'email'
  | 'mesh'
  | 'mock_police';

export interface SafetyLocationPoint {
  id: string;
  userId: string;
  lat: number;
  lon: number;
  accuracyMeters?: number | null;
  batteryPct?: number | null;
  networkState: 'online' | 'offline' | 'poor' | 'mesh_only' | 'unknown';
  source: string;
  mode: string;
  createdAt: string;
  uploadedAt?: string;
}

export interface DeliveryAttempt {
  id: string;
  alertId: string;
  contactId?: string;
  channel: DeliveryChannel;
  status: 'pending' | 'queued' | 'sending' | 'sent' | 'delivered' | 'failed' | 'acknowledged' | 'skipped';
  detail: string;
  providerMessageId?: string;
  providerStatus?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SafetyAlert {
  id: string;
  userId: string;
  userDisplayName: string;
  severity: AlertSeverity;
  status: AlertStatus;
  reason: string;
  location?: SafetyLocationPoint | null;
  sourceTransport: 'backend' | 'mesh' | 'local';
  createdAt: string;
  resolvedAt?: string;
  acknowledgedAt?: string;
  audioStatus: AudioStreamStatus;
  audioRoomName?: string;
  audioPolicy: {
    alertId: string;
    accessMode: 'none' | 'victim_started_one_way' | 'two_way_future_disabled';
    safeContactCanListen: boolean;
    safeContactCanSpeak: boolean;
    safeContactCanStartMicrophone: boolean;
    startsOnlyAfterSos: boolean;
  };
  deliveryAttempts: DeliveryAttempt[];
  metadata?: Record<string, unknown>;
}

export interface RouteProfile {
  id: string;
  userId: string;
  name: string;
  routeLines: Array<{ coordinates: [number, number][]; sampleCount: number }>;
  anchors: Array<{ id: string; label: string; lat: number; lon: number; confidence: number }>;
}

export interface MeshEnvelopeSummary {
  id: string;
  originUserId: string;
  kind: string;
  hopCount: number;
  createdAt: string;
}

export interface SafetyState {
  locations: SafetyLocationPoint[];
  latestLocation: SafetyLocationPoint | null;
  alerts: SafetyAlert[];
  routeProfile: RouteProfile | null;
  meshEnvelopes: MeshEnvelopeSummary[];
}
