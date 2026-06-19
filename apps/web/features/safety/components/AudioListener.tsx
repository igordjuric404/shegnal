'use client';

import { Radio } from 'lucide-react';
import React from 'react';

import { SafetyAlert } from '@/lib/safety/types';

type Props = {
  alert?: SafetyAlert;
};

export function AudioListener({ alert }: Props) {
  const status = alert?.audioStatus ?? 'idle';
  const isSos = alert?.severity === 'sos' && alert.status === 'sos_active';
  const label = !alert
    ? 'Live audio unavailable. Audio starts only after SOS.'
    : !isSos
      ? 'Live audio unavailable for warnings.'
      : status === 'streaming'
        ? "Listen Live Audio"
        : status === 'recording_fallback'
          ? 'Audio unavailable live; evidence recording fallback active'
          : status === 'stopped'
            ? 'Audio stream ended'
            : status === 'failed'
              ? 'Audio failed to start'
              : 'Waiting for victim phone to start audio...';

  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <Radio className="h-5 w-5 text-blue-700" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-slate-950">Live Audio</h2>
      </div>
      <p className="mt-3 text-lg font-semibold text-slate-900">{label}</p>
      <p className="mt-1 text-sm text-slate-600">
        {alert?.audioRoomName ? `Room ${alert.audioRoomName}` : 'Victim-started, one-way audio only.'}
      </p>
      <p className="mt-3 rounded-md bg-slate-100 p-3 text-xs text-slate-600">
        Safe contacts cannot remotely activate the microphone and cannot speak back in this mode.
      </p>
    </section>
  );
}
