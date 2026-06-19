export type LocationMode =
  | "demo_fast"
  | "sparse_normal"
  | "battery_saver"
  | "sos_active"
  | "stationary"
  | "mesh_only"
  | "stopped";

export type LocationSource =
  | "periodic"
  | "fresh_request"
  | "sos"
  | "anomaly"
  | "mesh"
  | "watch"
  | "manual"
  | "demo"
  | "demo_normal"
  | "demo_deviation"
  | "mesh_relay";

export type SafetyNetworkState =
  | "online"
  | "offline"
  | "poor"
  | "mesh_only"
  | "unknown";

export type AlertSeverity = "warning" | "sos";
export type AlertStatus =
  | "idle"
  | "warning"
  | "sos_active"
  | "resolved"
  | "cancelled";

export type TriggerReason =
  | "manual_hidden_ui"
  | "hidden_panel"
  | "tap_pattern"
  | "volume_pattern"
  | "voice_phrase"
  | "app_shortcut"
  | "action_button"
  | "apple_watch"
  | "watch_simulator"
  | "route_anomaly"
  | "safe_contact_request"
  | "missed_checkin"
  | "mesh_relay_test"
  | "demo";

export type DeliveryChannel =
  | "socket"
  | "push"
  | "sms"
  | "telegram"
  | "whatsapp"
  | "voice_call"
  | "email"
  | "mesh"
  | "mock_police";

export type DeliveryStatus =
  | "queued"
  | "sending"
  | "sent"
  | "delivered"
  | "failed"
  | "acknowledged"
  | "skipped";

export type AudioStreamStatus =
  | "idle"
  | "requesting_permission"
  | "requesting_token"
  | "connecting"
  | "streaming"
  | "recording_fallback"
  | "uploading_chunks"
  | "stopped"
  | "failed";

export type AudioAccessMode =
  | "none"
  | "victim_started_one_way"
  | "two_way_future_disabled";

export interface SafetyLocationPoint {
  id: string;
  userId: string;
  lat: number;
  lon: number;
  accuracyMeters?: number | null;
  altitudeMeters?: number | null;
  speedMps?: number | null;
  headingDeg?: number | null;
  batteryPct?: number | null;
  networkState: SafetyNetworkState;
  source: LocationSource;
  mode: LocationMode;
  createdAt: string;
  uploadedAt?: string;
}

export interface SafeContactPermissions {
  canReceiveWarnings: boolean;
  canReceiveSOS: boolean;
  canRequestLocation: boolean;
  canAccessLiveAudioDuringSOS: boolean;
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
  permissions: SafeContactPermissions;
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

export interface AlertAudioPolicy {
  alertId: string;
  accessMode: AudioAccessMode;
  safeContactCanListen: boolean;
  safeContactCanSpeak: boolean;
  safeContactCanStartMicrophone: boolean;
  startsOnlyAfterSos: boolean;
}

export interface SafetyAlert {
  id: string;
  userId: string;
  userDisplayName: string;
  severity: AlertSeverity;
  status: AlertStatus;
  reason: TriggerReason;
  location?: SafetyLocationPoint | null;
  sourceTransport: "backend" | "mesh" | "local";
  createdAt: string;
  resolvedAt?: string;
  acknowledgedAt?: string;
  audioStatus: AudioStreamStatus;
  audioRoomName?: string;
  audioPolicy: AlertAudioPolicy;
  deliveryAttempts: DeliveryAttempt[];
  metadata?: Record<string, unknown>;
}

export type LocationRequestStatus =
  | "pending"
  | "fulfilled"
  | "expired"
  | "failed"
  | "cancelled";

export type LocationRequestTransport =
  | "socket"
  | "push"
  | "socket_and_push"
  | "manual_demo";

export interface LocationRequestRecord {
  id: string;
  requesterContactId: string;
  requesterUserId?: string;
  targetUserId: string;
  status: LocationRequestStatus;
  transport: LocationRequestTransport;
  latestLocationPointIdAtRequest?: string | null;
  fulfilledLocationPointId?: string | null;
  failureReason?: string | null;
  createdAt: string;
  expiresAt: string;
  fulfilledAt?: string | null;
  expiredAt?: string | null;
  cancelledAt?: string | null;
}

export type MeshEnvelopeKind =
  | "sos"
  | "warning"
  | "location_point"
  | "ack"
  | "relay_ping";

export interface MeshEnvelope {
  protocolVersion: "safewalk.mesh.v1";
  id: string;
  originUserId: string;
  alertId?: string;
  kind: MeshEnvelopeKind;
  priority: 1 | 2 | 3 | 4 | 5;
  createdAt: string;
  expiresAt: string;
  hopLimit: number;
  hopCount: number;
  payload: {
    userDisplayName?: string;
    lat?: number;
    lon?: number;
    accuracyMeters?: number;
    reason?: TriggerReason;
    message?: string;
    batteryPct?: number;
    lastKnownLocationCreatedAt?: string;
  };
  signature?: string;
  relayPath?: string[];
}

export type TimeBucket =
  | "weekday_night"
  | "weekday_morning"
  | "weekday_day"
  | "weekday_evening"
  | "weekend_night"
  | "weekend_morning"
  | "weekend_day"
  | "weekend_evening";

export interface RouteAnchor {
  id: string;
  label: "home" | "work" | "school" | "gym" | "other";
  lat: number;
  lon: number;
  confidence: number;
}

export interface RouteLine {
  id: string;
  name: string;
  coordinates: [number, number][];
  timeBuckets: TimeBucket[];
  sampleCount: number;
}

export interface RouteProfile {
  id: string;
  userId: string;
  name: string;
  kind: "home_work" | "work_home" | "custom" | "demo" | "unknown";
  h3Resolution: number;
  h3Cells: string[];
  frequentCells: string[];
  routeLines: RouteLine[];
  anchors: RouteAnchor[];
  sampleCount: number;
  minSamplesRequired: number;
  lastTrainedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AnomalyScore {
  score: number;
  distanceFromCorridorMeters: number;
  nearestRouteId?: string;
  knownCell: boolean;
  unusualTime: boolean;
  poorAccuracy: boolean;
  ignoredBecauseAccuracy?: boolean;
  consecutiveHighScoreCount: number;
  threshold: number;
  reason: string;
  explanationParts: string[];
}

export interface AnomalyDecision {
  action: "none" | "warning";
  score: AnomalyScore;
  warningReason?: string;
  alert?: SafetyAlert;
}

export interface AudioChunk {
  id: string;
  alertId: string;
  localUri: string;
  durationSeconds: number;
  sizeBytes?: number;
  status: "recording" | "queued" | "uploading" | "uploaded" | "failed";
  createdAt: string;
  uploadedAt?: string;
  error?: string;
}

export interface AudioAccessLog {
  id: string;
  alertId: string;
  contactId?: string;
  userId: string;
  action:
    | "subscriber_token_issued"
    | "subscriber_denied"
    | "listen_started"
    | "listen_ended";
  reason?: string;
  createdAt: string;
}

export interface SafetySnapshot {
  locations: SafetyLocationPoint[];
  latestLocation: SafetyLocationPoint | null;
  alerts: SafetyAlert[];
  requests: LocationRequestRecord[];
  routeProfile: RouteProfile | null;
  meshEnvelopes: MeshEnvelope[];
  safeContacts: SafeContact[];
  audioChunks: AudioChunk[];
  audioAccessLogs: AudioAccessLog[];
}
