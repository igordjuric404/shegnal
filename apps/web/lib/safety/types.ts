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
  | 'mesh';

export type DeliveryStatus =
  | 'queued'
  | 'sending'
  | 'sent'
  | 'delivered'
  | 'failed'
  | 'acknowledged'
  | 'skipped';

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
  status: DeliveryStatus;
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
  kind: 'home_work' | 'work_home' | 'custom' | 'demo' | 'unknown';
  h3Resolution: number;
  h3Cells: string[];
  frequentCells: string[];
  routeLines: Array<{
    id: string;
    name: string;
    coordinates: [number, number][];
    timeBuckets: string[];
    sampleCount: number;
  }>;
  anchors: Array<{
    id: string;
    label: 'home' | 'work' | 'school' | 'gym' | 'other';
    lat: number;
    lon: number;
    confidence: number;
  }>;
  sampleCount: number;
  minSamplesRequired: number;
  lastTrainedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface MeshEnvelopeSummary {
  id: string;
  originUserId: string;
  kind: string;
  priority?: number;
  expiresAt?: string;
  hopCount: number;
  hopLimit?: number;
  relayPath?: string[];
  createdAt: string;
  payload?: {
    userDisplayName?: string;
    lat?: number;
    lon?: number;
    accuracyMeters?: number;
    reason?: string;
    message?: string;
    batteryPct?: number;
    lastKnownLocationCreatedAt?: string;
  };
}

export type LocationRequestStatus = 'pending' | 'fulfilled' | 'expired' | 'failed' | 'cancelled';

export interface LocationRequestRecord {
  id: string;
  requesterContactId: string;
  requesterUserId?: string;
  targetUserId: string;
  status: LocationRequestStatus;
  transport: 'socket' | 'push' | 'socket_and_push' | 'manual_demo';
  latestLocationPointIdAtRequest?: string | null;
  fulfilledLocationPointId?: string | null;
  failureReason?: string | null;
  createdAt: string;
  expiresAt: string;
  fulfilledAt?: string | null;
  expiredAt?: string | null;
  cancelledAt?: string | null;
}

export interface SafeContact {
  id: string;
  userId: string;
  name: string;
  phone?: string;
  email?: string;
  telegramChatId?: string;
  whatsapp?: string;
  pushToken?: string;
  channels: DeliveryChannel[];
  permissions: {
    canReceiveWarnings: boolean;
    canReceiveSOS: boolean;
    canRequestLocation: boolean;
    canAccessLiveAudioDuringSOS: boolean;
  };
}

export interface AudioChunk {
  id: string;
  alertId: string;
  localUri: string;
  durationSeconds: number;
  sizeBytes?: number;
  status: 'recording' | 'queued' | 'uploading' | 'uploaded' | 'failed';
  createdAt: string;
  uploadedAt?: string;
  error?: string;
}

export interface AudioAccessLog {
  id: string;
  alertId: string;
  contactId?: string;
  userId: string;
  action: 'subscriber_token_issued' | 'subscriber_denied' | 'listen_started' | 'listen_ended';
  reason?: string;
  createdAt: string;
}

export interface SafetyState {
  locations: SafetyLocationPoint[];
  latestLocation: SafetyLocationPoint | null;
  alerts: SafetyAlert[];
  requests: LocationRequestRecord[];
  routeProfile: RouteProfile | null;
  meshEnvelopes: MeshEnvelopeSummary[];
  safeContacts: SafeContact[];
  audioChunks: AudioChunk[];
  audioAccessLogs: AudioAccessLog[];
}
