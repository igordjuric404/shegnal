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

export type NetworkState =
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
  | "skipped"
  | "pending";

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
  networkState: NetworkState;
  source: LocationSource;
  mode: LocationMode;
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
  reason: TriggerReason;
  location?: SafetyLocationPoint | null;
  sourceTransport: "backend" | "mesh" | "local";
  createdAt: string;
  resolvedAt?: string;
  acknowledgedAt?: string;
  audioStatus: AudioStreamStatus;
  audioRoomName?: string;
  audioPolicy: {
    alertId: string;
    accessMode: "none" | "victim_started_one_way" | "two_way_future_disabled";
    safeContactCanListen: boolean;
    safeContactCanSpeak: boolean;
    safeContactCanStartMicrophone: boolean;
    startsOnlyAfterSos: boolean;
  };
  deliveryAttempts: DeliveryAttempt[];
  metadata?: Record<string, unknown>;
}

export interface SafeContact {
  id: string;
  userId: string;
  name: string;
  phone?: string;
  email?: string;
  telegramChatId?: string;
  whatsapp?: string;
  channels: DeliveryChannel[];
  permissions: {
    canReceiveWarnings: boolean;
    canReceiveSOS: boolean;
    canRequestLocation: boolean;
    canAccessLiveAudioDuringSOS: boolean;
  };
}

export interface MeshEnvelope {
  protocolVersion: "safewalk.mesh.v1";
  id: string;
  originUserId: string;
  alertId?: string;
  kind: "sos" | "warning" | "location_point" | "ack" | "relay_ping";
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

export interface RouteProfile {
  id: string;
  userId: string;
  name: string;
  kind: "home_work" | "work_home" | "custom" | "demo" | "unknown";
  h3Resolution: number;
  h3Cells: string[];
  frequentCells: string[];
  routeLines: {
    id: string;
    name: string;
    coordinates: [number, number][];
    timeBuckets: string[];
    sampleCount: number;
  }[];
  anchors: {
    id: string;
    label: string;
    lat: number;
    lon: number;
    confidence: number;
  }[];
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

export interface AudioChunk {
  id: string;
  alertId: string;
  durationSeconds: number;
  encrypted: boolean;
  localUri: string;
  status: "recording" | "queued" | "uploading" | "uploaded" | "failed";
  createdAt: string;
  uploadedAt?: string;
  error?: string;
}
