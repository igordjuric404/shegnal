'use client';

import { Radio } from 'lucide-react';
import React from 'react';

type Props = {
  alertId?: string;
  status: 'idle' | 'connecting' | 'listening_live' | 'ended' | 'queued';
};

export function AudioListener({ alertId, status }: Props) {
  const label =
    status === 'listening_live'
      ? "Listening live from Ana's phone"
      : status === 'queued'
        ? 'Recording locally, 3 chunks queued'
        : status === 'connecting'
          ? 'Connecting to one-way audio'
          : status === 'ended'
            ? 'Audio stream ended'
            : 'No active SOS audio';

  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <Radio className="h-5 w-5 text-blue-700" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-slate-950">Live Audio</h2>
      </div>
      <p className="mt-3 text-lg font-semibold text-slate-900">{label}</p>
      <p className="mt-1 text-sm text-slate-600">
        {alertId ? `Room sos_${alertId}` : 'Audio can start only after victim-side SOS.'}
      </p>
      <p className="mt-3 rounded-md bg-slate-100 p-3 text-xs text-slate-600">
        Safe contacts cannot remotely activate the microphone and cannot speak back in this mode.
      </p>
    </section>
  );
}
