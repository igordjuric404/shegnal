'use client';

import {
  Activity,
  Bell,
  Bluetooth,
  Compass,
  MapPin,
  PhoneCall,
  RefreshCcw,
  Route,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import React from 'react';
import { useEffect, useMemo, useState } from 'react';

import {
  createAlert,
  evaluatePoint,
  getSafetyState,
  ingestMesh,
  requestFreshLocation,
  seedDemoRoute,
} from '@/lib/safety/api';
import { DeliveryAttempt, SafetyAlert, SafetyLocationPoint, SafetyState } from '@/lib/safety/types';

import { AudioListener } from './AudioListener';

const channels = ['socket', 'push', 'sms', 'telegram', 'whatsapp', 'voice_call', 'email', 'mesh'];

const normalPoint = (): SafetyLocationPoint => ({
  id: `normal-${Date.now()}`,
  userId: 'demo-user-ana',
  lat: 44.815,
  lon: 20.4672,
  accuracyMeters: 16,
  batteryPct: 73,
  networkState: 'online',
  source: 'demo_normal',
  mode: 'demo_fast',
  createdAt: new Date().toISOString(),
});

const deviationPoint = (): SafetyLocationPoint => ({
  id: `deviation-${Date.now()}`,
  userId: 'demo-user-ana',
  lat: 44.8218,
  lon: 20.4798,
  accuracyMeters: 18,
  batteryPct: 71,
  networkState: 'online',
  source: 'demo_deviation',
  mode: 'demo_fast',
  createdAt: new Date().toISOString(),
});

function demoAlert(reason: string, sourceTransport: SafetyAlert['sourceTransport'] = 'backend'): SafetyAlert {
  const now = new Date().toISOString();
  const alert: SafetyAlert = {
    id: `alert-${Date.now()}`,
    userId: 'demo-user-ana',
    userDisplayName: 'Ana',
    severity: 'sos',
    status: 'sos_active',
    reason,
    sourceTransport,
    location: deviationPoint(),
    createdAt: now,
    audioStatus: 'idle',
    audioPolicy: {
      alertId: `alert-${Date.now()}`,
      accessMode: 'victim_started_one_way',
      safeContactCanListen: true,
      safeContactCanSpeak: false,
      safeContactCanStartMicrophone: false,
      startsOnlyAfterSos: true,
    },
    deliveryAttempts: channels
      .filter((channel) => channel !== 'mesh')
      .map((channel) => ({
        id: `${channel}-${now}`,
        alertId: `alert-${now}`,
        channel: channel as DeliveryAttempt['channel'],
        status: 'pending',
        detail: 'Pending fanout',
        createdAt: now,
        updatedAt: now,
      })),
  };
  alert.audioPolicy.alertId = alert.id;
  alert.deliveryAttempts = alert.deliveryAttempts.map((attempt) => ({ ...attempt, alertId: alert.id }));
  return alert;
}

export function SafetyDashboard() {
  const [state, setState] = useState<SafetyState>({
    locations: [],
    latestLocation: null,
    alerts: [],
    routeProfile: null,
    meshEnvelopes: [],
  });
  const [status, setStatus] = useState('Connecting to safety backend');

  const activeAlert = state.alerts[0];
  const latestLocation = state.latestLocation ?? activeAlert?.location ?? normalPoint();
  const latestAttempts = useMemo(
    () => new Map((activeAlert?.deliveryAttempts ?? []).map((attempt) => [attempt.channel, attempt])),
    [activeAlert],
  );

  const refresh = async () => {
    try {
      const next = await getSafetyState();
      setState(next);
      setStatus('Safety backend connected');
    } catch {
      setStatus('Safety backend unavailable. Start the server to run the demo.');
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const run = async (label: string, action: () => Promise<unknown>) => {
    setStatus(label);
    try {
      await action();
      await refresh();
      setStatus(`${label} complete`);
    } catch (error) {
      setStatus(`${label} failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  };

  const simulateSOS = async (reason: string) => {
    await run(`SOS via ${reason}`, async () => createAlert(demoAlert(reason)));
  };

  const simulateMesh = async () => {
    const alert = demoAlert('tap_pattern', 'mesh');
    await run('Offline SOS mesh relay', async () => ingestMesh(alert));
  };

  return (
    <main className="min-h-dvh bg-rose-50 text-slate-950">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 lg:px-6">
        <header className="flex flex-col gap-3 border-b border-rose-200 pb-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-medium text-red-700">SheSafe safe-contact cockpit</p>
            <h1 className="text-2xl font-bold tracking-normal text-slate-950 md:text-3xl">
              Ana&apos;s Walk Companion
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-blue-700 px-4 text-sm font-semibold text-white"
              onClick={() => run('Requesting fresh location', requestFreshLocation)}
            >
              <RefreshCcw className="h-4 w-4" aria-hidden="true" />
              Request Fresh Location
            </button>
            <button
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-slate-900 px-4 text-sm font-semibold text-white"
              onClick={refresh}
            >
              <Activity className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
          </div>
        </header>

        <section className="grid gap-3 md:grid-cols-4">
          {[
            ['Alert state', activeAlert?.status ?? 'idle', ShieldAlert],
            ['Last location', `${latestLocation.lat.toFixed(4)}, ${latestLocation.lon.toFixed(4)}`, MapPin],
            ['Sparse mode', '5-minute label / 15s demo', Smartphone],
            ['Mesh', activeAlert?.sourceTransport === 'mesh' ? 'Delivered via relay' : 'Ready', Bluetooth],
          ].map(([label, value, Icon]) => (
            <div key={String(label)} className="rounded-md border border-slate-200 bg-white p-4">
              <Icon className="h-5 w-5 text-red-700" aria-hidden="true" />
              <p className="mt-3 text-xs font-medium uppercase text-slate-500">{String(label)}</p>
              <p className="mt-1 text-base font-semibold text-slate-950">{String(value)}</p>
            </div>
          ))}
        </section>

        <section className="grid gap-4 xl:grid-cols-[1.3fr_0.7fr]">
          <div className="min-w-0 rounded-md border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Route className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-950">Live Map</h2>
              </div>
              <p className="text-xs text-slate-500">{status}</p>
            </div>
            <div className="relative mt-4 h-[420px] overflow-hidden rounded-md border border-slate-200 bg-slate-100">
              <div className="absolute left-[12%] top-[58%] h-3 w-[72%] -rotate-12 rounded-full bg-emerald-500" />
              <div className="absolute left-[28%] top-[48%] h-3 w-[32%] -rotate-12 rounded-full bg-emerald-600" />
              <div className="absolute left-[62%] top-[28%] h-24 w-1 rotate-45 bg-red-500" />
              <div className="absolute left-[48%] top-[46%] rounded-md bg-white px-3 py-2 text-xs font-semibold text-emerald-800 shadow">
                Usual route corridor
              </div>
              <div className="absolute left-[68%] top-[24%] rounded-full border-4 border-white bg-red-600 p-3 shadow">
                <MapPin className="h-6 w-6 text-white" aria-hidden="true" />
              </div>
              <div className="absolute left-[70%] top-[36%] max-w-48 rounded-md bg-white p-3 text-sm shadow">
                <p className="font-semibold text-red-700">Deviation point</p>
                <p className="text-xs text-slate-600">
                  Warning, not distress, until SOS trigger fires.
                </p>
              </div>
              <div className="absolute bottom-4 left-4 rounded-md bg-white p-3 text-sm shadow">
                Last known {new Date(latestLocation.createdAt).toLocaleTimeString()}
              </div>
            </div>
          </div>

          <div className="min-w-0 flex flex-col gap-4">
            <AudioListener alert={activeAlert} />
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2">
                <Compass className="h-5 w-5 text-blue-700" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-950">Demo Controls</h2>
              </div>
              <div className="mt-3 grid gap-2">
                <button className="min-h-11 rounded-md bg-emerald-700 px-3 text-sm font-semibold text-white" onClick={() => run('Normal commute', async () => evaluatePoint(normalPoint()))}>
                  Simulate normal commute
                </button>
                <button className="min-h-11 rounded-md bg-amber-600 px-3 text-sm font-semibold text-white" onClick={() => run('Route deviation', async () => { await seedDemoRoute(); await evaluatePoint(deviationPoint()); await evaluatePoint(deviationPoint()); })}>
                  Simulate deviation warning
                </button>
                {['tap_pattern', 'volume_pattern', 'voice_phrase', 'action_button', 'apple_watch'].map((reason) => (
                  <button key={reason} className="min-h-11 rounded-md bg-red-700 px-3 text-sm font-semibold text-white" onClick={() => simulateSOS(reason)}>
                    SOS: {reason}
                  </button>
                ))}
                <button className="min-h-11 rounded-md bg-slate-900 px-3 text-sm font-semibold text-white" onClick={simulateMesh}>
                  Offline SOS via mesh relay
                </button>
              </div>
            </section>
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 rounded-md border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-red-700" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-950">Alert Timeline</h2>
            </div>
            <div className="mt-3 divide-y divide-slate-200">
              {(state.alerts.length ? state.alerts : [activeAlert].filter(Boolean)).map((alert) => (
                <div key={alert!.id} className="py-3">
                  <p className="font-semibold text-slate-950">
                    {alert!.severity.toUpperCase()} via {alert!.reason}
                  </p>
                  <p className="text-sm text-slate-600">
                    {alert!.status} · {alert!.sourceTransport === 'mesh' ? 'Delivered via mesh relay' : 'Backend fanout'}
                  </p>
                </div>
              ))}
              {!activeAlert && state.alerts.length === 0 && (
                <p className="py-3 text-sm text-slate-600">No alerts yet.</p>
              )}
            </div>
          </div>

          <div className="min-w-0 rounded-md border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2">
              <PhoneCall className="h-5 w-5 text-blue-700" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-950">Delivery Matrix</h2>
            </div>
            <div className="mt-3 max-w-full overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2">Channel</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {channels.map((channel) => {
                    const attempt = latestAttempts.get(channel as DeliveryAttempt['channel']);
                    return (
                      <tr key={channel} className="border-b border-slate-100">
                        <td className="py-2 font-medium text-slate-900">{channel}</td>
                        <td className="py-2">
                          <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">
                            {attempt?.status ?? 'pending'}
                          </span>
                        </td>
                        <td className="py-2 text-slate-600">{attempt?.detail ?? 'Waiting for alert'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
