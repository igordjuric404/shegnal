import {
  Compass,
  Footprints,
  MapPinned,
  ShieldCheck,
} from "lucide-react-native";
import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import Map from "~/components/home/Map";

import { HiddenGestureTrigger } from "../triggers/HiddenGestureTrigger";
import { HiddenSafetyPanel } from "./HiddenSafetyPanel";

const hiddenGesture = new HiddenGestureTrigger();

export function WalkCompanionHome() {
  const [panelOpen, setPanelOpen] = useState(false);
  const [distanceKm, setDistanceKm] = useState(2.4);
  const routeNotes = useMemo(
    () => [
      "Park loop clear",
      "Sparse 5-minute mode",
      "Weather: 22C, light wind",
    ],
    [],
  );

  const onTitlePress = () => {
    if (hiddenGesture.recordTitleTap()) setPanelOpen(true);
  };

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-slate-50">
      <ScrollView className="flex-1" contentContainerClassName="pb-8">
        <View className="px-4 pb-3 pt-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Today walk title"
            className="min-h-11 justify-center"
            onPress={onTitlePress}
          >
            <Text className="text-2xl font-bold text-slate-950">
              Today&apos;s Walk
            </Text>
          </Pressable>
          <Text className="text-sm text-slate-600">
            Battery-friendly route companion
          </Text>
        </View>

        <View className="mx-4 h-80 overflow-hidden rounded-md border border-slate-200 bg-white">
          <Map />
        </View>

        <View className="mx-4 mt-4 grid gap-3">
          <View className="flex-row gap-3">
            <View className="flex-1 rounded-md border border-slate-200 bg-white p-3">
              <View className="flex-row items-center gap-2">
                <Footprints size={20} color="#0f172a" />
                <Text className="font-semibold text-slate-900">Distance</Text>
              </View>
              <Text className="mt-2 text-2xl font-bold text-slate-950">
                {distanceKm.toFixed(1)} km
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Compass heading"
              className="min-h-24 flex-1 rounded-md border border-slate-200 bg-white p-3"
              onLongPress={() => setPanelOpen(true)}
              delayLongPress={3000}
            >
              <View className="flex-row items-center gap-2">
                <Compass size={20} color="#0f172a" />
                <Text className="font-semibold text-slate-900">Heading</Text>
              </View>
              <Text className="mt-2 text-2xl font-bold text-slate-950">NE</Text>
            </Pressable>
          </View>

          <View className="rounded-md border border-slate-200 bg-white p-3">
            <View className="flex-row items-center gap-2">
              <MapPinned size={20} color="#0f172a" />
              <Text className="font-semibold text-slate-900">Route notes</Text>
            </View>
            {routeNotes.map((note) => (
              <Text key={note} className="mt-2 text-sm text-slate-600">
                {note}
              </Text>
            ))}
          </View>

          <View className="rounded-md border border-blue-200 bg-blue-50 p-3">
            <View className="flex-row items-center gap-2">
              <ShieldCheck size={20} color="#1d4ed8" />
              <Text className="font-semibold text-blue-950">Walk mode</Text>
            </View>
            <Text className="mt-1 text-sm text-blue-900">
              Sparse 5-minute mode. Demo beacons are accelerated to 15 seconds.
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add demo distance"
            className="min-h-11 items-center justify-center rounded-md bg-slate-900 px-4"
            onPress={() => setDistanceKm((value) => value + 0.1)}
          >
            <Text className="font-semibold text-white">Log walk segment</Text>
          </Pressable>
        </View>
      </ScrollView>

      {panelOpen && <HiddenSafetyPanel onClose={() => setPanelOpen(false)} />}
    </SafeAreaView>
  );
}
