import {
  Bell,
  Compass,
  Footprints,
  LocateFixed,
  MapPinned,
  Navigation,
  ShieldCheck,
} from "lucide-react-native";
import { MotiView } from "moti";
import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import Map from "~/components/home/Map";

import { locationModeIntervalsMs, safeContacts } from "../config";
import { locationBeaconService } from "../location/LocationBeaconService";
import { HiddenGestureTrigger } from "../triggers/HiddenGestureTrigger";
import { SafetyLocationPoint } from "../types";
import { HiddenSafetyPanel } from "./HiddenSafetyPanel";

const hiddenGesture = new HiddenGestureTrigger();

function formatInterval(ms: number | null) {
  if (!ms) return "Paused";
  const minutes = Math.round(ms / 60_000);
  return minutes <= 1 ? "1 min" : `${minutes} min`;
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCoordinate(point: SafetyLocationPoint | null) {
  if (!point) return "Waiting for first fix";
  return `${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`;
}

export function WalkCompanionHome() {
  const [panelOpen, setPanelOpen] = useState(false);
  const [distanceKm, setDistanceKm] = useState(2.4);
  const [lastCheckIn, setLastCheckIn] = useState<SafetyLocationPoint | null>(
    locationBeaconService.getLastPoint(),
  );
  const [checkInStatus, setCheckInStatus] = useState<
    "idle" | "sending" | "sent" | "failed"
  >("idle");
  const [checkInMessage, setCheckInMessage] = useState<string | null>(null);

  const sparseInterval = formatInterval(locationModeIntervalsMs.sparse_normal);
  const trustedContactNames = safeContacts.map((contact) => contact.name);
  const primaryContact = trustedContactNames[0] ?? "trusted contact";
  const contactSummary =
    trustedContactNames.length > 1
      ? `${primaryContact} + ${trustedContactNames.length - 1}`
      : primaryContact;

  const routeNotes = useMemo(
    () => [
      {
        title: "Route",
        detail: "North Market passage",
        icon: MapPinned,
      },
      {
        title: "Sharing mode",
        detail: `${sparseInterval} sparse updates`,
        icon: Navigation,
      },
      {
        title: "Fresh request",
        detail: safeContacts.some(
          (contact) => contact.permissions.canRequestLocation,
        )
          ? "Allowed for trusted contacts"
          : "Disabled",
        icon: Bell,
      },
    ],
    [sparseInterval],
  );

  const onTitlePress = () => {
    if (hiddenGesture.recordTitleTap()) setPanelOpen(true);
  };

  const sendManualCheckIn = async () => {
    if (checkInStatus === "sending") return;

    setCheckInStatus("sending");
    setCheckInMessage(null);

    try {
      const point = await locationBeaconService.getFreshPoint("manual");
      await locationBeaconService.sendPoint(point);
      setLastCheckIn(point);
      setDistanceKm((value) => Number((value + 0.1).toFixed(1)));
      setCheckInStatus("sent");
      setCheckInMessage(
        `Sent at ${formatTime(point.createdAt)} from ${formatCoordinate(point)}`,
      );
    } catch (error) {
      setCheckInStatus("failed");
      setCheckInMessage(
        error instanceof Error ? error.message : "Unable to send location",
      );
    }
  };

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        contentContainerClassName="pb-28"
        showsVerticalScrollIndicator={false}
      >
        <View className="px-5 pb-4 pt-3">
          <View className="flex-row items-start justify-between">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="SheSafe live sharing"
              className="min-h-11 flex-row items-center gap-3"
              onPress={onTitlePress}
              hitSlop={10}
            >
              <View className="h-11 w-11 items-center justify-center rounded-full border border-primary bg-primary">
                <Text className="font-poppins-extrabold text-base text-primary-foreground">
                  S
                </Text>
              </View>
              <View>
                <Text className="font-poppins-semibold text-[11px] uppercase text-muted-foreground">
                  SheSafe
                </Text>
                <Text className="font-poppins-extrabold text-xl text-foreground">
                  Live sharing
                </Text>
              </View>
            </Pressable>
            <View className="min-h-11 justify-center rounded-full border border-accent bg-card px-4">
              <Text className="font-poppins-semibold text-xs text-accent">
                Active
              </Text>
            </View>
          </View>

          <View className="mt-5 rounded-lg border border-border bg-card p-4 shadow-sm shadow-primary/10">
            <View className="flex-row items-start gap-3">
              <View className="h-10 w-10 items-center justify-center rounded-full border border-accent bg-accent">
                <ShieldCheck size={18} color="#FFFFFF" />
              </View>
              <View className="flex-1">
                <Text className="font-poppins-extrabold text-xl text-foreground">
                  Sharing walk location
                </Text>
                <Text className="mt-1 font-poppins text-sm leading-5 text-muted-foreground">
                  Trusted contacts can see sparse updates and request one fresh
                  location when needed.
                </Text>
              </View>
            </View>

            <View className="mt-4 flex-row gap-2">
              <View className="flex-1 rounded-lg border border-muted bg-background p-3">
                <Text className="font-poppins text-[11px] uppercase text-muted-foreground">
                  Update cadence
                </Text>
                <Text className="mt-1 font-poppins-extrabold text-lg text-foreground">
                  {sparseInterval}
                </Text>
              </View>
              <View className="flex-1 rounded-lg border border-muted bg-background p-3">
                <Text className="font-poppins text-[11px] uppercase text-muted-foreground">
                  Shared with
                </Text>
                <Text className="mt-1 font-poppins-extrabold text-lg text-foreground">
                  {contactSummary}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <MotiView
          from={{ opacity: 0, translateY: 16 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{ type: "timing", duration: 260 }}
          className="mx-5 h-[420px] overflow-hidden rounded-lg border border-primary bg-card shadow-lg shadow-primary/10"
        >
          <Map />
          <View className="absolute left-4 right-4 top-4 flex-row items-center justify-between rounded-full border border-border bg-card/95 px-3 py-2">
            <View className="flex-row items-center gap-2">
              <LocateFixed size={15} color="#3F7B74" />
              <Text className="font-poppins-semibold text-xs text-foreground">
                Live sharing
              </Text>
            </View>
            <Text className="font-poppins-semibold text-xs text-muted-foreground">
              {sparseInterval} updates
            </Text>
          </View>
          <View className="absolute bottom-4 left-4 right-4 rounded-lg border border-primary bg-card/95 p-4">
            <View className="flex-row items-start justify-between gap-3">
              <View className="flex-1">
                <Text className="font-poppins text-[11px] uppercase text-muted-foreground">
                  Current walk
                </Text>
                <Text className="mt-1 font-poppins-semibold text-base text-foreground">
                  North Market passage
                </Text>
                <Text className="mt-1 font-poppins text-xs leading-5 text-muted-foreground">
                  Last point: {formatCoordinate(lastCheckIn)}
                </Text>
              </View>
              <View className="items-end">
                <Text className="font-poppins-extrabold text-lg text-primary">
                  {distanceKm.toFixed(1)}
                </Text>
                <Text className="font-poppins text-[11px] text-muted-foreground">
                  km
                </Text>
              </View>
            </View>
          </View>
        </MotiView>

        <View className="mx-5 mt-4 flex-row gap-2">
          <View className="flex-1 rounded-lg border border-border bg-card p-3">
            <Text className="font-poppins text-[11px] uppercase text-muted-foreground">
              Distance
            </Text>
            <Text className="mt-1 font-poppins-extrabold text-xl text-foreground">
              {distanceKm.toFixed(1)} km
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Compass heading"
            className="min-h-16 flex-1 rounded-lg border border-border bg-card p-3"
            onLongPress={() => setPanelOpen(true)}
            delayLongPress={3000}
          >
            <View className="flex-row items-center gap-2">
              <Compass size={15} color="#9E3B5A" />
              <Text className="font-poppins text-[11px] uppercase text-muted-foreground">
                Bearing
              </Text>
            </View>
            <Text className="mt-1 font-poppins-extrabold text-xl text-foreground">
              NE
            </Text>
          </Pressable>
          <View className="flex-1 rounded-lg border border-border bg-card p-3">
            <View className="flex-row items-center gap-2">
              <Navigation size={15} color="#3F7B74" />
              <Text className="font-poppins text-[11px] uppercase text-muted-foreground">
                Mode
              </Text>
            </View>
            <Text className="mt-1 font-poppins-extrabold text-xl text-accent">
              Sparse
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send current location to trusted contacts"
          className={`mx-5 mt-5 min-h-14 flex-row items-center justify-between rounded-full border border-primary bg-primary px-5 shadow-md shadow-primary/20 ${
            checkInStatus === "sending" ? "opacity-70" : ""
          }`}
          onPress={sendManualCheckIn}
          disabled={checkInStatus === "sending"}
        >
          <View className="flex-row items-center gap-3">
            <Footprints size={20} color="#FFFFFF" />
            <Text className="font-poppins-semibold text-base text-primary-foreground">
              {checkInStatus === "sending"
                ? "Sending location..."
                : "Send current location"}
            </Text>
          </View>
          <Text className="font-poppins-semibold text-sm text-primary-foreground">
            Now
          </Text>
        </Pressable>

        {checkInMessage && (
          <View
            className={`mx-5 mt-3 rounded-lg border p-3 ${
              checkInStatus === "failed"
                ? "border-destructive bg-destructive/10"
                : "border-accent bg-accent/10"
            }`}
          >
            <Text
              className={`font-poppins-semibold text-sm ${
                checkInStatus === "failed" ? "text-destructive" : "text-accent"
              }`}
            >
              {checkInMessage}
            </Text>
          </View>
        )}

        <View className="mx-5 mt-5 rounded-lg border border-border bg-card p-4 shadow-sm shadow-primary/10">
          <View className="mb-4 flex-row items-end justify-between border-b border-border pb-3">
            <View>
              <Text className="font-poppins text-[11px] uppercase text-muted-foreground">
                Trusted contacts
              </Text>
              <Text className="font-poppins-extrabold text-2xl text-foreground">
                Sharing circle
              </Text>
            </View>
            <Bell size={19} color="#3F7B74" />
          </View>
          {safeContacts.map((contact) => (
            <View
              key={contact.id}
              className="mt-3 rounded-lg border border-muted bg-background p-3"
            >
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1">
                  <Text className="font-poppins-semibold text-base text-foreground">
                    {contact.name}
                  </Text>
                  <Text className="mt-1 font-poppins text-xs text-muted-foreground">
                    {contact.permissions.canRequestLocation
                      ? "Can request a fresh location"
                      : "Receives sparse updates only"}
                  </Text>
                </View>
                <View className="rounded-full border border-accent bg-card px-3 py-2">
                  <Text className="font-poppins-semibold text-[11px] text-accent">
                    {contact.channels.length} channels
                  </Text>
                </View>
              </View>
            </View>
          ))}
        </View>

        <View className="mx-5 mt-5 rounded-lg border border-border bg-card p-4 shadow-sm shadow-primary/10">
          <View className="mb-1 flex-row items-center gap-2">
            <MapPinned size={18} color="#9E3B5A" />
            <Text className="font-poppins-extrabold text-lg text-foreground">
              Walk status
            </Text>
          </View>
          {routeNotes.map((note) => {
            const NoteIcon = note.icon;
            return (
              <View
                key={note.title}
                className="mt-3 flex-row items-center gap-3 border-b border-muted pb-3 last:border-b-0"
              >
                <View className="h-9 w-9 items-center justify-center rounded-full border border-secondary bg-secondary">
                  <NoteIcon size={17} color="#211523" />
                </View>
                <View className="flex-1">
                  <Text className="font-poppins text-xs uppercase text-muted-foreground">
                    {note.title}
                  </Text>
                  <Text className="font-poppins-semibold text-sm text-foreground">
                    {note.detail}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {panelOpen && <HiddenSafetyPanel onClose={() => setPanelOpen(false)} />}
    </SafeAreaView>
  );
}
