'use client';

import {
  Activity,
  Bell,
  Bluetooth,
  CheckCircle2,
  Clock3,
  MapPin,
  PhoneCall,
  RefreshCcw,
  Route,
  ShieldAlert,
  UserRound,
} from 'lucide-react';
import React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  acknowledgeAlert,
  expireLocationRequests,
  getSafetyState,
  requestFreshLocation,
  resolveAlert,
} from '@/lib/safety/api';
import { socket } from '@/lib/socket';

import {
  AlertStatus,
  DeliveryAttempt,
  DeliveryChannel,
  DeliveryStatus,
  LocationRequestRecord,
  LocationRequestStatus,
  SafetyAlert,
  SafetyLocationPoint,
  SafetyState,
} from '@/lib/safety/types';

import { AudioListener } from './AudioListener';
import { SafetyMap } from './SafetyMap';

const emptyState: SafetyState = {
  locations: [],
  latestLocation: null,
  alerts: [],
  requests: [],
  routeProfile: null,
  meshEnvelopes: [],
  safeContacts: [],
  audioChunks: [],
  audioAccessLogs: [],
};

const deliveryChannels: DeliveryChannel[] = [
  'socket',
  'push',
  'sms',
  'telegram',
  'whatsapp',
  'voice_call',
  'email',
  'mesh',
];

const triggerLabels: Record<string, string> = {
  manual_hidden_ui: 'Hidden safety panel',
  hidden_panel: 'Hidden safety panel',
  tap_pattern: 'Tap pattern',
  volume_pattern: 'Volume button pattern',
  voice_phrase: 'Voice phrase',
  app_shortcut: 'App shortcut',
  action_button: 'Action Button',
  apple_watch: 'Apple Watch',
  watch_simulator: 'Watch simulator',
  route_anomaly: 'Route anomaly',
  safe_contact_request: 'Safe-contact request',
  missed_checkin: 'Missed check-in',
  mesh_relay_test: 'Mesh relay',
  demo: 'Demo source',
};

function formatTime(value?: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function formatLocation(point: SafetyLocationPoint | null | undefined) {
  if (!point) return 'No location';
  return `${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`;
}

function statusClass(status: AlertStatus | DeliveryStatus | LocationRequestStatus | 'connected' | 'error' | 'idle') {
  if (['delivered', 'sent', 'acknowledged', 'fulfilled', 'connected', 'resolved'].includes(status)) {
    return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
  }
  if (['sos_active', 'failed', 'error'].includes(status)) {
    return 'bg-red-50 text-red-700 ring-red-200';
  }
  if (['warning', 'pending', 'queued', 'sending'].includes(status)) {
    return 'bg-amber-50 text-amber-700 ring-amber-200';
  }
  return 'bg-slate-100 text-slate-700 ring-slate-200';
}

function StatusBadge({ children, status }: { children: React.ReactNode; status: Parameters<typeof statusClass>[0] }) {
  return (
    <span className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ring-1 ${statusClass(status)}`}>
      {children}
    </span>
  );
}

function activeAlert(alerts: SafetyAlert[]) {
  return (
    alerts.find((alert) => alert.status === 'sos_active') ??
    alerts.find((alert) => alert.status === 'warning') ??
    alerts[0] ??
    null
  );
}

function triggerLabel(reason: string) {
  return triggerLabels[reason] ?? reason.replaceAll('_', ' ');
}

function anomalyExplanation(alert: SafetyAlert) {
  const raw = alert.metadata?.anomalyScore;
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const score = typeof record.score === 'number' ? record.score : null;
  const distance =
    typeof record.distanceFromCorridorMeters === 'number' ? record.distanceFromCorridorMeters : null;
  const parts = Array.isArray(record.explanationParts)
    ? record.explanationParts.filter((item): item is string => typeof item === 'string')
    : [];
  return { score, distance, parts };
}

function MetricCard({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="rounded-md border border-slate-200 bg-white p-4">
      <Icon className="h-5 w-5 text-blue-700" aria-hidden="true" />
      <p className="mt-3 text-xs font-medium uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-base font-semibold text-slate-950">{value}</p>
      {detail && <p className="mt-1 text-xs text-slate-600">{detail}</p>}
    </div>
  );
}

function LocationDetails({ point }: { point: SafetyLocationPoint | null }) {
  if (!point) {
    return <p className="text-sm text-slate-600">No backend location has been received yet.</p>;
  }

  return (
    <dl className="grid gap-2 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-slate-500">Coordinates</dt>
        <dd className="font-medium text-slate-950">{formatLocation(point)}</dd>
      </div>
      <div>
        <dt className="text-slate-500">Updated</dt>
        <dd className="font-medium text-slate-950">{formatTime(point.createdAt)}</dd>
      </div>
      <div>
        <dt className="text-slate-500">Accuracy</dt>
        <dd className="font-medium text-slate-950">
          {point.accuracyMeters ? `${Math.round(point.accuracyMeters)}m` : 'Unknown'}
        </dd>
      </div>
      <div>
        <dt className="text-slate-500">Source / mode</dt>
        <dd className="font-medium text-slate-950">
          {point.source} / {point.mode}
        </dd>
      </div>
    </dl>
  );
}

function AlertTimeline({
  alerts,
  onAcknowledge,
  onResolve,
  busy,
}: {
  alerts: SafetyAlert[];
  onAcknowledge: (alertId: string) => void;
  onResolve: (alertId: string) => void;
  busy: boolean;
}) {
  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <Bell className="h-5 w-5 text-red-700" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-slate-950">Alert Timeline</h2>
      </div>
      <div className="mt-3 divide-y divide-slate-200">
        {alerts.length === 0 && <p className="py-3 text-sm text-slate-600">No backend alerts recorded.</p>}
        {alerts.map((alert) => {
          const anomaly = anomalyExplanation(alert);
          return (
            <article key={alert.id} className="py-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-semibold text-slate-950">
                    {alert.severity.toUpperCase()} · {triggerLabel(alert.reason)}
                  </p>
                  <p className="text-sm text-slate-600">
                    {formatTime(alert.createdAt)} · {alert.sourceTransport}
                    {alert.sourceTransport === 'mesh' ? ' relay' : ' fanout'}
                  </p>
                  {alert.location && (
                    <p className="mt-1 text-xs text-slate-500">Location {formatLocation(alert.location)}</p>
                  )}
                  {anomaly && (
                    <p className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-800">
                      Score {anomaly.score?.toFixed(2) ?? 'unknown'}
                      {anomaly.distance !== null ? ` · ${anomaly.distance}m from corridor` : ''}
                      {anomaly.parts.length > 0 ? ` · ${anomaly.parts.join('; ')}` : ''}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <StatusBadge status={alert.status}>{alert.status}</StatusBadge>
                  <StatusBadge status={alert.audioStatus === 'failed' ? 'failed' : 'idle'}>
                    audio {alert.audioStatus}
                  </StatusBadge>
                </div>
              </div>
              {alert.status !== 'resolved' && alert.status !== 'cancelled' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-300 px-3 text-sm font-semibold text-slate-900 disabled:text-slate-400"
                    disabled={busy}
                    onClick={() => onAcknowledge(alert.id)}
                    type="button"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Acknowledge
                  </button>
                  <button
                    className="inline-flex min-h-10 items-center gap-2 rounded-md bg-slate-900 px-3 text-sm font-semibold text-white disabled:bg-slate-300"
                    disabled={busy}
                    onClick={() => onResolve(alert.id)}
                    type="button"
                  >
                    Resolve
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function DeliveryMatrix({ alert }: { alert: SafetyAlert | null }) {
  const attemptsByChannel = useMemo(
    () => new Map((alert?.deliveryAttempts ?? []).map((attempt) => [attempt.channel, attempt])),
    [alert],
  );
  const channels = useMemo(() => {
    const next = new Set(deliveryChannels);
    for (const attempt of alert?.deliveryAttempts ?? []) next.add(attempt.channel);
    return [...next];
  }, [alert]);

  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <PhoneCall className="h-5 w-5 text-blue-700" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-slate-950">Delivery Matrix</h2>
      </div>
      {!alert && <p className="mt-3 text-sm text-slate-600">No alert fanout has run.</p>}
      {alert && (
        <div className="mt-3 max-w-full overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2">Channel</th>
                <th className="py-2">Status</th>
                <th className="py-2">Detail</th>
                <th className="py-2">Provider</th>
              </tr>
            </thead>
            <tbody>
              {channels.map((channel) => {
                const attempt = attemptsByChannel.get(channel) as DeliveryAttempt | undefined;
                return (
                  <tr key={channel} className="border-b border-slate-100">
                    <td className="py-2 font-medium text-slate-900">{channel}</td>
                    <td className="py-2">
                      {attempt ? (
                        <StatusBadge status={attempt.status}>{attempt.status}</StatusBadge>
                      ) : (
                        <span className="text-xs font-medium text-slate-500">not attempted</span>
                      )}
                    </td>
                    <td className="py-2 text-slate-600">
                      {attempt?.error ?? attempt?.detail ?? 'No backend attempt recorded'}
                    </td>
                    <td className="py-2 text-slate-600">
                      {attempt?.providerStatus ?? attempt?.providerMessageId ?? '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function LocationRequests({
  requests,
  onExpire,
  busy,
}: {
  requests: LocationRequestRecord[];
  onExpire: () => void;
  busy: boolean;
}) {
  const pendingCount = requests.filter((request) => request.status === 'pending').length;
  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Clock3 className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-950">Location Requests</h2>
        </div>
        <button
          className="min-h-10 rounded-md border border-slate-300 px-3 text-sm font-semibold text-slate-900 disabled:text-slate-400"
          disabled={busy || pendingCount === 0}
          onClick={onExpire}
          type="button"
        >
          Expire pending
        </button>
      </div>
      <div className="mt-3 divide-y divide-slate-200">
        {requests.length === 0 && <p className="py-3 text-sm text-slate-600">No fresh-location requests recorded.</p>}
        {requests.slice(0, 8).map((request) => (
          <div key={request.id} className="py-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-950">{request.id}</p>
              <StatusBadge status={request.status}>{request.status}</StatusBadge>
            </div>
            <p className="mt-1 text-slate-600">
              {request.requesterContactId} → {request.targetUserId} · {request.transport}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Created {formatTime(request.createdAt)} · Expires {formatTime(request.expiresAt)}
            </p>
            {request.failureReason && <p className="mt-1 text-xs text-red-700">{request.failureReason}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}

function MeshRelay({ state }: { state: SafetyState }) {
  const meshAlerts = state.alerts.filter((alert) => alert.sourceTransport === 'mesh');
  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <Bluetooth className="h-5 w-5 text-blue-700" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-slate-950">Mesh Relay</h2>
      </div>
      <p className="mt-3 text-sm text-slate-700">
        {state.meshEnvelopes.length} envelope(s), {meshAlerts.length} alert(s) delivered via mesh.
      </p>
      <div className="mt-3 divide-y divide-slate-200">
        {state.meshEnvelopes.length === 0 && (
          <p className="py-3 text-sm text-slate-600">No mesh envelopes ingested by the backend.</p>
        )}
        {state.meshEnvelopes.slice(0, 5).map((envelope) => (
          <div key={envelope.id} className="py-3 text-sm">
            <p className="font-semibold text-slate-950">
              {envelope.kind} · hop {envelope.hopCount}
              {envelope.hopLimit !== undefined ? `/${envelope.hopLimit}` : ''}
            </p>
            <p className="text-slate-600">
              {envelope.originUserId} · {formatTime(envelope.createdAt)}
            </p>
            {envelope.relayPath && envelope.relayPath.length > 0 && (
              <p className="mt-1 text-xs text-slate-500">{envelope.relayPath.join(' → ')}</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function SafetyDashboard() {
  const [state, setState] = useState<SafetyState>(emptyState);
  const [backendStatus, setBackendStatus] = useState('Loading safety backend');
  const [socketStatus, setSocketStatus] = useState<'idle' | 'connected' | 'error'>('idle');
  const [socketDetail, setSocketDetail] = useState('Socket not connected');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionResult, setActionResult] = useState('');
  const [targetUserId, setTargetUserId] = useState(
    () => process.env.NEXT_PUBLIC_SAFETY_TARGET_USER_ID ?? '',
  );
  const [contactId, setContactId] = useState(() => process.env.NEXT_PUBLIC_SAFETY_CONTACT_ID ?? '');

  const currentAlert = useMemo(() => activeAlert(state.alerts), [state.alerts]);
  const latestLocation = state.latestLocation ?? currentAlert?.location ?? null;
  const selectedContact = state.safeContacts.find((contact) => contact.id === contactId) ?? null;

  const refresh = useCallback(async () => {
    const next = await getSafetyState();
    setState(next);
    setBackendStatus('Safety backend connected');
    return next;
  }, []);

  useEffect(() => {
    refresh().catch((error) => {
      setBackendStatus(error instanceof Error ? error.message : 'Safety backend unavailable');
    });
  }, [refresh]);

  useEffect(() => {
    if (!targetUserId) {
      const nextUserId = state.latestLocation?.userId ?? state.safeContacts[0]?.userId ?? state.alerts[0]?.userId;
      if (nextUserId) setTargetUserId(nextUserId);
    }
    if (!contactId) {
      const nextContactId = state.safeContacts.find((contact) => contact.userId === targetUserId)?.id;
      if (nextContactId) setContactId(nextContactId);
      else if (state.safeContacts[0]?.id) setContactId(state.safeContacts[0].id);
    }
  }, [contactId, state.alerts, state.latestLocation, state.safeContacts, targetUserId]);

  useEffect(() => {
    const refreshFromSocket = () => {
      refresh().catch((error) => {
        setBackendStatus(error instanceof Error ? error.message : 'Safety backend unavailable');
      });
    };
    const onConnect = () => {
      setSocketStatus('connected');
      setSocketDetail('Live socket connected');
    };
    const onConnectError = (error: Error) => {
      setSocketStatus('error');
      setSocketDetail(error.message);
    };
    const onDisconnect = () => {
      setSocketStatus('idle');
      setSocketDetail('Socket disconnected');
    };
    const events = [
      'safety:location',
      'safety:alert',
      'safety:delivery',
      'safety:mesh',
      'safety:route',
      'safety:audio',
      'location-request:created',
      'location-request:fulfilled',
      'location-request:failed',
      'location-request:expired',
      'location-request:cancelled',
      'alert:acknowledged',
      'alert:audio-started',
      'alert:audio-ended',
      'alert:mesh-relayed',
    ];

    socket.on('connect', onConnect);
    socket.on('connect_error', onConnectError);
    socket.on('disconnect', onDisconnect);
    events.forEach((event) => socket.on(event, refreshFromSocket));
    socket.connect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('connect_error', onConnectError);
      socket.off('disconnect', onDisconnect);
      events.forEach((event) => socket.off(event, refreshFromSocket));
      socket.disconnect();
    };
  }, [refresh]);

  const runAction = async (label: string, action: () => Promise<string>) => {
    setBusyAction(label);
    setActionResult('');
    try {
      const message = await action();
      await refresh();
      setActionResult(message);
    } catch (error) {
      setActionResult(`${label} failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    } finally {
      setBusyAction(null);
    }
  };

  const submitLocationRequest = () => {
    if (!targetUserId || !contactId) {
      setActionResult('Choose a monitored user and authorized safe contact first.');
      return;
    }
    void runAction('Request fresh location', async () => {
      const result = await requestFreshLocation({
        targetUserId,
        requesterContactId: contactId,
      });
      return `Location request ${result.request.id} created with status ${result.request.status}. Last-known location ${
        result.lastKnownLocation ? 'returned.' : 'not available.'
      }`;
    });
  };

  return (
    <main className="min-h-dvh bg-slate-50 text-slate-950">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 lg:px-6">
        <header className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-medium text-blue-700">SheSafe</p>
            <h1 className="text-2xl font-bold tracking-normal text-slate-950 md:text-3xl">
              Safe-Contact Cockpit
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {backendStatus} · {socketDetail}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-slate-900 px-4 text-sm font-semibold text-white"
              onClick={() => {
                void runAction('Refresh safety state', async () => {
                  await refresh();
                  return 'Safety state refreshed.';
                });
              }}
              type="button"
            >
              <Activity className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
          </div>
        </header>

        <section className="rounded-md border border-slate-200 bg-white p-4">
          <div className="grid gap-3 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
            <label className="text-sm font-medium text-slate-700">
              Monitored user
              <input
                className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-sm text-slate-950"
                list="safety-user-options"
                onChange={(event) => setTargetUserId(event.target.value)}
                value={targetUserId}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Safe contact
              <input
                className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-sm text-slate-950"
                list="safety-contact-options"
                onChange={(event) => setContactId(event.target.value)}
                value={contactId}
              />
            </label>
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-blue-700 px-4 text-sm font-semibold text-white disabled:bg-slate-300 disabled:text-slate-600"
              disabled={Boolean(busyAction) || !targetUserId || !contactId}
              onClick={submitLocationRequest}
              type="button"
            >
              <RefreshCcw className="h-4 w-4" aria-hidden="true" />
              Request Fresh Location
            </button>
          </div>
          <datalist id="safety-user-options">
            {[...new Set(state.safeContacts.map((contact) => contact.userId).concat(state.locations.map((point) => point.userId)))]
              .filter(Boolean)
              .map((userId) => (
                <option key={userId} value={userId} />
              ))}
          </datalist>
          <datalist id="safety-contact-options">
            {state.safeContacts.map((contact) => (
              <option key={contact.id} value={contact.id}>
                {contact.name}
              </option>
            ))}
          </datalist>
          {actionResult && (
            <p
              className={`mt-3 rounded-md p-3 text-sm ${
                actionResult.includes('failed') ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-800'
              }`}
            >
              {actionResult}
            </p>
          )}
        </section>

        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <MetricCard
            detail={socketDetail}
            icon={Activity}
            label="Socket"
            value={socketStatus === 'connected' ? 'Connected' : socketStatus === 'error' ? 'Error' : 'Idle'}
          />
          <MetricCard
            detail={currentAlert ? triggerLabel(currentAlert.reason) : 'No active alert'}
            icon={ShieldAlert}
            label="Alert State"
            value={currentAlert?.status ?? 'idle'}
          />
          <MetricCard
            detail={latestLocation ? formatTime(latestLocation.createdAt) : undefined}
            icon={MapPin}
            label="Last Location"
            value={formatLocation(latestLocation)}
          />
          <MetricCard
            detail={state.routeProfile ? `${state.routeProfile.sampleCount} samples` : 'No profile'}
            icon={Route}
            label="Route Profile"
            value={state.routeProfile?.name ?? 'Untrained'}
          />
          <MetricCard
            detail={`${state.meshEnvelopes.length} envelope(s)`}
            icon={Bluetooth}
            label="Mesh"
            value={state.alerts.some((alert) => alert.sourceTransport === 'mesh') ? 'Received' : 'No relay'}
          />
        </section>

        <section className="grid gap-4 xl:grid-cols-[1.35fr_0.65fr]">
          <div className="min-w-0 rounded-md border border-slate-200 bg-white p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-2">
                <Route className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-950">Live Map</h2>
              </div>
              {state.routeProfile && <StatusBadge status="connected">{state.routeProfile.kind}</StatusBadge>}
            </div>
            <div className="mt-4">
              <SafetyMap alerts={state.alerts} latestLocation={latestLocation} routeProfile={state.routeProfile} />
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-950">Latest Location</h3>
                <div className="mt-2">
                  <LocationDetails point={latestLocation} />
                </div>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-950">Route Anomaly</h3>
                <p className="mt-2 text-sm text-slate-600">
                  {state.routeProfile
                    ? `${state.routeProfile.routeLines.length} route line(s), ${state.routeProfile.anchors.length} anchor(s), trained ${formatTime(
                        state.routeProfile.lastTrainedAt,
                      )}.`
                    : 'No backend route profile is trained.'}
                </p>
                {state.alerts
                  .filter((alert) => alert.reason === 'route_anomaly')
                  .slice(0, 2)
                  .map((alert) => (
                    <p key={alert.id} className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-800">
                      {triggerLabel(alert.reason)} · {alert.status} · {formatTime(alert.createdAt)}
                    </p>
                  ))}
              </div>
            </div>
          </div>

          <div className="min-w-0 space-y-4">
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2">
                <UserRound className="h-5 w-5 text-blue-700" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-950">Authorized Contact</h2>
              </div>
              {selectedContact ? (
                <dl className="mt-3 grid gap-2 text-sm">
                  <div>
                    <dt className="text-slate-500">Name</dt>
                    <dd className="font-medium text-slate-950">{selectedContact.name}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Channels</dt>
                    <dd className="font-medium text-slate-950">{selectedContact.channels.join(', ')}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Permissions</dt>
                    <dd className="font-medium text-slate-950">
                      {selectedContact.permissions.canRequestLocation ? 'location request' : 'no location request'} ·{' '}
                      {selectedContact.permissions.canAccessLiveAudioDuringSOS ? 'audio access' : 'no audio access'}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-3 text-sm text-slate-600">No authorized safe contact selected.</p>
              )}
            </section>
            <AudioListener alert={currentAlert ?? undefined} contactId={contactId || undefined} />
            <LocationRequests
              busy={Boolean(busyAction)}
              onExpire={() => {
                void runAction('Expire pending requests', async () => {
                  const result = await expireLocationRequests();
                  return `${result.expired.length} request(s) expired.`;
                });
              }}
              requests={state.requests}
            />
            <MeshRelay state={state} />
          </div>
        </section>

        <section className="grid gap-4 xl:grid-cols-2">
          <AlertTimeline
            alerts={state.alerts}
            busy={Boolean(busyAction)}
            onAcknowledge={(alertId) => {
              void runAction('Acknowledge alert', async () => {
                await acknowledgeAlert(alertId);
                return `Alert ${alertId} acknowledged.`;
              });
            }}
            onResolve={(alertId) => {
              void runAction('Resolve alert', async () => {
                await resolveAlert(alertId);
                return `Alert ${alertId} resolved.`;
              });
            }}
          />
          <DeliveryMatrix alert={currentAlert} />
        </section>
      </div>
    </main>
  );
}
