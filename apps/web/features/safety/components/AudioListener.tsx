'use client';

import { Radio, Square, Waves } from 'lucide-react';
import React from 'react';
import { useEffect, useRef, useState } from 'react';

import type { RemoteTrack, Room as LiveKitRoom } from 'livekit-client';

import { requestSubscriberToken } from '@/lib/safety/api';

import { SafetyAlert } from '@/lib/safety/types';

type Props = {
  alert?: SafetyAlert;
  contactId?: string;
};

export function AudioListener({ alert, contactId }: Props) {
  const [statusText, setStatusText] = useState('');
  const [connectionState, setConnectionState] = useState<'idle' | 'requesting' | 'connecting' | 'connected' | 'failed'>(
    'idle',
  );
  const roomRef = useRef<LiveKitRoom | null>(null);
  const audioHostRef = useRef<HTMLDivElement>(null);

  const status = alert?.audioStatus ?? 'idle';
  const isSos = alert?.severity === 'sos' && alert.status === 'sos_active';
  const canListen =
    Boolean(alert?.id) &&
    Boolean(contactId) &&
    isSos &&
    status === 'streaming' &&
    alert?.audioPolicy.safeContactCanListen === true;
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

  const disconnect = () => {
    roomRef.current?.disconnect();
    roomRef.current = null;
    audioHostRef.current?.replaceChildren();
    setConnectionState('idle');
    setStatusText('Disconnected from audio room.');
  };

  useEffect(() => {
    disconnect();
    return () => {
      roomRef.current?.disconnect();
      roomRef.current = null;
      audioHostRef.current?.replaceChildren();
    };
  }, [alert?.id, status]);

  const listen = async () => {
    if (!alert?.id || !contactId) {
      setConnectionState('failed');
      setStatusText('Missing alert or safe-contact identity.');
      return;
    }
    if (!canListen) {
      setConnectionState('failed');
      setStatusText('Audio is not available for subscriber access yet.');
      return;
    }

    setConnectionState('requesting');
    setStatusText('Requesting subscriber token...');
    try {
      const token = await requestSubscriberToken(alert.id, contactId);
      if (!token.url) {
        throw new Error('LIVEKIT_URL_NOT_CONFIGURED');
      }

      setConnectionState('connecting');
      setStatusText(`Connecting to ${token.roomName}...`);
      const { Room } = await import('livekit-client');
      const room = new Room({ adaptiveStream: true, dynacast: true });
      room.on('trackSubscribed', (track: RemoteTrack) => {
        if (track.kind !== 'audio') return;
        const element = track.attach();
        element.autoplay = true;
        element.setAttribute('data-safety-audio-track', 'true');
        audioHostRef.current?.appendChild(element);
      });
      room.on('trackUnsubscribed', (track: RemoteTrack) => {
        track.detach().forEach((element) => element.remove());
      });

      await room.connect(token.url, token.token, { autoSubscribe: true });
      roomRef.current = room;
      setConnectionState('connected');
      setStatusText(`Connected to ${token.roomName}. Waiting for audio track if none is audible yet.`);
    } catch (error) {
      roomRef.current?.disconnect();
      roomRef.current = null;
      audioHostRef.current?.replaceChildren();
      setConnectionState('failed');
      setStatusText(error instanceof Error ? error.message : 'Audio connection failed.');
    }
  };

  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <Radio className="h-5 w-5 text-blue-700" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-slate-950">Live Audio</h2>
      </div>
      <p className="mt-3 text-base font-semibold text-slate-900">{label}</p>
      <p className="mt-1 text-sm text-slate-600">
        {alert?.audioRoomName ? `Room ${alert.audioRoomName}` : 'Victim-started, one-way audio only.'}
      </p>
      <div ref={audioHostRef} className="sr-only" aria-live="off" />
      <div className="mt-3 flex flex-wrap gap-2">
        {connectionState === 'connected' ? (
          <button
            className="inline-flex min-h-11 items-center gap-2 rounded-md bg-slate-900 px-3 text-sm font-semibold text-white"
            onClick={disconnect}
            type="button"
          >
            <Square className="h-4 w-4" aria-hidden="true" />
            Disconnect
          </button>
        ) : (
          <button
            className="inline-flex min-h-11 items-center gap-2 rounded-md bg-blue-700 px-3 text-sm font-semibold text-white disabled:bg-slate-300 disabled:text-slate-600"
            disabled={!canListen || connectionState === 'requesting' || connectionState === 'connecting'}
            onClick={listen}
            type="button"
          >
            <Waves className="h-4 w-4" aria-hidden="true" />
            Listen
          </button>
        )}
      </div>
      {statusText && (
        <p
          className={`mt-3 rounded-md p-3 text-xs ${
            connectionState === 'failed' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-800'
          }`}
        >
          {statusText}
        </p>
      )}
      <p className="mt-3 rounded-md bg-slate-100 p-3 text-xs text-slate-600">
        Safe contacts cannot remotely activate the microphone and cannot speak back in this mode.
      </p>
    </section>
  );
}
