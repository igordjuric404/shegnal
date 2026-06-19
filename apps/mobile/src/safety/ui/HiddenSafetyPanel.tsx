import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { alertStateMachine } from "../alerts/AlertStateMachine";
import {
  simulateDeviation,
  simulateNormalCommute,
} from "../anomaly/DemoRouteSeeder";
import { routeAnomalyDetector } from "../anomaly/RouteAnomalyDetector";
import { triggerRegistry } from "../triggers/TriggerRegistry";
import { SafetyAlert } from "../types";
import { SafeContactsScreen } from "./SafeContactsScreen";
import { SOSCountdown } from "./SOSCountdown";
import { TriggerSettingsScreen } from "./TriggerSettingsScreen";

type Props = {
  onClose: () => void;
};

export function HiddenSafetyPanel({ onClose }: Props) {
  const [alert, setAlert] = useState<SafetyAlert | null>(null);
  const [countdown, setCountdown] = useState(false);
  const [meshStatus, setMeshStatus] = useState(
    "Offline mesh fallback runs only when the safety API is unreachable",
  );
  const [routeStatus, setRouteStatus] = useState("Demo route seeded");

  useEffect(() => alertStateMachine.subscribe(setAlert), []);

  const sendSOS = async () => {
    setCountdown(false);
    const nextAlert = await alertStateMachine.startSOS("hidden_panel");
    setMeshStatus(
      nextAlert.sourceTransport === "backend"
        ? "SOS accepted by backend; delivery status is tracked by provider attempts"
        : "SOS stored locally; offline mesh/SMS/audio fallbacks were attempted",
    );
  };

  const simulateRoute = async (deviate: boolean) => {
    const point = deviate ? simulateDeviation() : simulateNormalCommute();
    const first = await routeAnomalyDetector.evaluate(point);
    const second = deviate ? await routeAnomalyDetector.evaluate(point) : first;
    setRouteStatus(second?.reason ?? "Route profile ready");
  };

  return (
    <View className="absolute inset-x-4 bottom-4 top-16 rounded-md border border-slate-200 bg-slate-50 shadow-lg">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="text-xl font-bold text-slate-950">Walk tools</Text>
            <Text className="text-sm text-slate-600">
              Private demo controls
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close hidden panel"
            className="min-h-11 min-w-11 items-center justify-center rounded-md bg-white"
            onPress={onClose}
          >
            <Text className="text-lg font-bold text-slate-700">x</Text>
          </Pressable>
        </View>

        {countdown ? (
          <SOSCountdown
            onCancel={() => setCountdown(false)}
            onConfirm={sendSOS}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Test SOS"
            className="min-h-12 items-center justify-center rounded-md bg-red-700 px-4"
            onPress={() => setCountdown(true)}
          >
            <Text className="font-bold text-white">Test SOS</Text>
          </Pressable>
        )}

        <View className="grid gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Simulate normal commute"
            className="min-h-11 justify-center rounded-md bg-emerald-700 px-4"
            onPress={() => simulateRoute(false)}
          >
            <Text className="font-semibold text-white">
              Simulate normal commute
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Simulate route deviation"
            className="min-h-11 justify-center rounded-md bg-amber-600 px-4"
            onPress={() => simulateRoute(true)}
          >
            <Text className="font-semibold text-white">
              Simulate deviation warning
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Simulate Apple Watch SOS"
            className="min-h-11 justify-center rounded-md bg-slate-900 px-4"
            onPress={() => triggerRegistry.trigger("apple_watch")}
          >
            <Text className="font-semibold text-white">
              Watch simulator SOS
            </Text>
          </Pressable>
        </View>

        <View className="rounded-md bg-white p-3">
          <Text className="font-semibold text-slate-900">Current alert</Text>
          <Text className="text-sm text-slate-600">
            {alert ? `${alert.status} via ${alert.reason}` : "No active alert"}
          </Text>
          <Text className="mt-1 text-xs text-slate-500">{routeStatus}</Text>
          <Text className="text-xs text-slate-500">{meshStatus}</Text>
        </View>

        <TriggerSettingsScreen />
        <SafeContactsScreen />
      </ScrollView>
    </View>
  );
}
