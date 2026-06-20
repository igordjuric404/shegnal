'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import { useMemo } from 'react';

import type { LatLngBoundsExpression, LatLngExpression, LatLngTuple } from 'leaflet';

import MapContainer from '@/components/dashboard/map/MapContainer';
import TileLayer from '@/components/dashboard/map/TileLayer';

import { RouteProfile, SafetyAlert, SafetyLocationPoint } from '@/lib/safety/types';

const Circle = dynamic(() => import('react-leaflet').then((mod) => mod.Circle), { ssr: false });
const CircleMarker = dynamic(() => import('react-leaflet').then((mod) => mod.CircleMarker), {
  ssr: false,
});
const Polyline = dynamic(() => import('react-leaflet').then((mod) => mod.Polyline), {
  ssr: false,
});
const Popup = dynamic(() => import('react-leaflet').then((mod) => mod.Popup), { ssr: false });

type Props = {
  latestLocation: SafetyLocationPoint | null;
  routeProfile: RouteProfile | null;
  alerts: SafetyAlert[];
};

const tileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

function toLatLng(point: SafetyLocationPoint): LatLngTuple {
  return [point.lat, point.lon];
}

function routeCoordinates(routeProfile: RouteProfile | null): LatLngTuple[][] {
  return (
    routeProfile?.routeLines
      .map((line) => line.coordinates.map(([lon, lat]) => [lat, lon] as LatLngTuple))
      .filter((line) => line.length > 1) ?? []
  );
}

function collectBounds(
  latestLocation: SafetyLocationPoint | null,
  routeProfile: RouteProfile | null,
  alerts: SafetyAlert[],
): LatLngBoundsExpression | undefined {
  const points: LatLngTuple[] = [];
  if (latestLocation) points.push(toLatLng(latestLocation));
  for (const line of routeCoordinates(routeProfile)) points.push(...line);
  for (const anchor of routeProfile?.anchors ?? []) points.push([anchor.lat, anchor.lon]);
  for (const alert of alerts) {
    if (alert.location) points.push(toLatLng(alert.location));
  }

  if (points.length < 2) return undefined;
  return points;
}

function centerFor(
  latestLocation: SafetyLocationPoint | null,
  routeProfile: RouteProfile | null,
  alerts: SafetyAlert[],
): LatLngExpression | null {
  if (latestLocation) return toLatLng(latestLocation);
  const alertLocation = alerts.find((alert) => alert.location)?.location;
  if (alertLocation) return toLatLng(alertLocation);
  const firstRoutePoint = routeCoordinates(routeProfile)[0]?.[0];
  if (firstRoutePoint) return firstRoutePoint;
  const firstAnchor = routeProfile?.anchors[0];
  if (firstAnchor) return [firstAnchor.lat, firstAnchor.lon];
  return null;
}

function colorForAlert(alert: SafetyAlert) {
  if (alert.severity === 'sos') return '#dc2626';
  if (alert.reason === 'route_anomaly') return '#d97706';
  return '#2563eb';
}

export function SafetyMap({ latestLocation, routeProfile, alerts }: Props) {
  const routeLines = useMemo(() => routeCoordinates(routeProfile), [routeProfile]);
  const center = useMemo(
    () => centerFor(latestLocation, routeProfile, alerts),
    [alerts, latestLocation, routeProfile],
  );
  const bounds = useMemo(
    () => collectBounds(latestLocation, routeProfile, alerts),
    [alerts, latestLocation, routeProfile],
  );

  if (!center) {
    return (
      <div className="flex h-[420px] items-center justify-center rounded-md border border-slate-200 bg-slate-100 p-6 text-center text-sm text-slate-600">
        No backend location or trained route profile is available yet.
      </div>
    );
  }

  return (
    <MapContainer
      key={`${Array.isArray(center) ? center.join(':') : 'center'}:${routeLines.length}:${alerts.length}`}
      center={center}
      bounds={bounds}
      boundsOptions={{ padding: [32, 32] }}
      zoom={15}
      scrollWheelZoom
      className="z-0 h-[420px] w-full rounded-md border border-slate-200"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url={tileUrl}
      />

      {routeLines.map((line, index) => (
        <Polyline
          key={`${routeProfile?.id ?? 'route'}-${index}`}
          positions={line}
          pathOptions={{ color: '#059669', weight: 5, opacity: 0.72 }}
        />
      ))}

      {routeProfile?.anchors.map((anchor) => (
        <CircleMarker
          key={anchor.id}
          center={[anchor.lat, anchor.lon]}
          radius={7}
          pathOptions={{ color: '#047857', fillColor: '#10b981', fillOpacity: 0.9 }}
        >
          <Popup>
            <div className="text-sm">
              <p className="font-semibold capitalize">{anchor.label}</p>
              <p>Confidence {Math.round(anchor.confidence * 100)}%</p>
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {latestLocation && (
        <>
          {latestLocation.accuracyMeters && latestLocation.accuracyMeters > 0 && (
            <Circle
              center={toLatLng(latestLocation)}
              radius={latestLocation.accuracyMeters}
              pathOptions={{ color: '#2563eb', fillColor: '#60a5fa', fillOpacity: 0.14 }}
            />
          )}
          <CircleMarker
            center={toLatLng(latestLocation)}
            radius={9}
            pathOptions={{ color: '#1d4ed8', fillColor: '#2563eb', fillOpacity: 1 }}
          >
            <Popup>
              <div className="text-sm">
                <p className="font-semibold">Latest location</p>
                <p>{new Date(latestLocation.createdAt).toLocaleString()}</p>
                <p>
                  {latestLocation.lat.toFixed(5)}, {latestLocation.lon.toFixed(5)}
                </p>
                <p>
                  {latestLocation.source} / {latestLocation.mode}
                </p>
              </div>
            </Popup>
          </CircleMarker>
        </>
      )}

      {alerts
        .filter((alert) => alert.location)
        .slice(0, 20)
        .map((alert) => (
          <CircleMarker
            key={alert.id}
            center={toLatLng(alert.location!)}
            radius={alert.severity === 'sos' ? 12 : 10}
            pathOptions={{
              color: colorForAlert(alert),
              fillColor: colorForAlert(alert),
              fillOpacity: 0.75,
              weight: 3,
            }}
          >
            <Popup>
              <div className="text-sm">
                <p className="font-semibold">{alert.severity.toUpperCase()}</p>
                <p>{alert.reason}</p>
                <p>{new Date(alert.createdAt).toLocaleString()}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}
    </MapContainer>
  );
}
