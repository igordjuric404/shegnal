export type LocationSource =
  | "periodic"
  | "fresh_request"
  | "sos"
  | "demo_normal"
  | "demo_deviation"
  | "mesh_relay";

export type AlertSeverity = "warning" | "sos";
export type AlertStatus = "idle" | "warning" | "sos_active" | "resolved";

export type TriggerReason =
  | "hidden_panel"
  | "tap_pattern"
  | "volume_pattern"
  | "voice_phrase"
  | "action_button"
  | "apple_watch"
  | "watch_simulator"
  | "route_anomaly"
  | "demo";

export type DeliveryChannel =
  | "socket"
  | "push"
  | "sms"
  | "telegram"
  | "whatsapp"
  | "voice_call"
  | "email"
  | "mesh";

export type DeliveryStatus =
  | "pending"
  | "sent"
  | "delivered"
  | "failed"
  | "queued";

export interface SafetyLocationPoint {
  id: string;
  lat: number;
  lon: number;
  accuracyMeters?: number | null;
  speedMps?: number | null;
  headingDeg?: number | null;
  batteryPct?: number | null;
  networkState: "online" | "offline" | "mesh_only" | "unknown";
  source: LocationSource;
  createdAt: string;
}

export interface DeliveryAttempt {
  id: string;
  channel: DeliveryChannel;
  status: DeliveryStatus;
  detail: string;
  updatedAt: string;
}

export interface SafetyAlert {
  id: string;
  severity: AlertSeverity;
  status: AlertStatus;
  reason: TriggerReason;
  location?: SafetyLocationPoint;
  sourceTransport: "backend" | "mesh" | "local";
  createdAt: string;
  resolvedAt?: string;
  deliveryAttempts: DeliveryAttempt[];
}

export interface LocationRequestRecord {
  id: string;
  requesterContactId: string;
  targetUserId: string;
  status: "pending" | "fulfilled" | "expired" | "failed";
  createdAt: string;
  expiresAt: string;
  pointId?: string;
}

export interface MeshEnvelope {
  id: string;
  alertId: string;
  senderDeviceId: string;
  payload: SafetyAlert;
  signature: string;
  hopCount: number;
  hopLimit: number;
  createdAt: string;
}

export interface RouteProfile {
  id: string;
  label: string;
  h3Cells: string[];
  routeLine: { lat: number; lon: number }[];
  timeBuckets: string[];
  anchors: { label: string; lat: number; lon: number }[];
}

export interface AnomalyScore {
  score: number;
  distanceFromCorridorMeters: number;
  knownCell: boolean;
  unusualTime: boolean;
  reason: string;
}
