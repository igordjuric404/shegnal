import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  MapPinned,
  Radio,
  ShieldAlert,
  Watch,
  X,
} from "lucide-react-native";
import { MotiView } from "moti";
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
    <View className="absolute inset-0 bg-foreground/50 px-4 pb-4 pt-14">
      <MotiView
        from={{ opacity: 0, translateY: 28 }}
        animate={{ opacity: 1, translateY: 0 }}
        transition={{ type: "timing", duration: 260 }}
        className="flex-1 overflow-hidden rounded-lg border border-primary bg-background shadow-2xl shadow-foreground/30"
      >
        <ScrollView
          contentContainerClassName="gap-4 p-4 pb-8"
          showsVerticalScrollIndicator={false}
        >
          <View className="items-center">
            <View className="h-1 w-16 rounded-full bg-primary" />
          </View>

          <View className="flex-row items-start justify-between border-b border-border pb-4">
            <View className="flex-1 pr-3">
              <View className="flex-row items-center gap-3">
                <View className="h-12 w-12 items-center justify-center rounded-full border border-primary bg-primary">
                  <ShieldAlert size={20} color="#FFFFFF" />
                </View>
                <View>
                  <Text className="font-poppins text-xs uppercase text-muted-foreground">
                    Backstage signal
                  </Text>
                  <Text className="font-poppins-extrabold text-2xl text-foreground">
                    Safety controls
                  </Text>
                </View>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close private walk tools"
              className="h-11 w-11 items-center justify-center rounded-full border border-primary bg-card"
              onPress={onClose}
            >
              <X size={20} color="#211523" />
            </Pressable>
          </View>

          <View className="rounded-lg border border-destructive bg-card p-4">
            <Text className="font-poppins text-xs uppercase text-destructive">
              Emergency channel
            </Text>
            <Text className="mt-1 font-poppins-semibold text-lg leading-6 text-foreground">
              The same SOS path, held behind the quiet surface.
            </Text>
            {countdown ? (
              <View className="mt-3">
                <SOSCountdown
                  onCancel={() => setCountdown(false)}
                  onConfirm={sendSOS}
                />
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Test SOS"
                className="mt-4 min-h-14 flex-row items-center justify-center gap-2 rounded-full border border-destructive bg-destructive px-4"
                onPress={() => setCountdown(true)}
              >
                <AlertTriangle size={20} color="#FFFFFF" />
                <Text className="font-poppins-semibold text-base text-destructive-foreground">
                  Test SOS countdown
                </Text>
              </Pressable>
            )}
          </View>

          <View className="rounded-lg border border-border bg-card p-4">
            <View className="mb-3 flex-row items-start justify-between border-b border-border pb-3">
              <View>
                <Text className="font-poppins text-xs uppercase text-muted-foreground">
                  Route rehearsal
                </Text>
                <Text className="font-poppins-extrabold text-xl text-foreground">
                  Pattern check
                </Text>
              </View>
              <MapPinned size={20} color="#3F7B74" />
            </View>
            <View className="gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Simulate normal commute"
                className="min-h-12 flex-row items-center justify-between rounded-full border border-secondary bg-secondary px-4"
                onPress={() => simulateRoute(false)}
              >
                <View className="flex-row items-center gap-2">
                  <CheckCircle2 size={18} color="#276749" />
                  <Text className="font-poppins-semibold text-secondary-foreground">
                    Usual path
                  </Text>
                </View>
                <ChevronDown size={18} color="#6B4F5C" />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Simulate route deviation"
                className="min-h-12 flex-row items-center justify-between rounded-full border border-accent bg-accent px-4"
                onPress={() => simulateRoute(true)}
              >
                <View className="flex-row items-center gap-2">
                  <AlertTriangle size={18} color="#FFFFFF" />
                  <Text className="font-poppins-semibold text-accent-foreground">
                    Unusual drift
                  </Text>
                </View>
                <ChevronDown size={18} color="#FFFFFF" />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Simulate Apple Watch SOS"
                className="min-h-12 flex-row items-center justify-between rounded-full border border-foreground bg-foreground px-4"
                onPress={() => triggerRegistry.trigger("apple_watch")}
              >
                <View className="flex-row items-center gap-2">
                  <Watch size={18} color="#FFFFFF" />
                  <Text className="font-poppins-semibold text-background">
                    Watch simulator SOS
                  </Text>
                </View>
                <ChevronDown size={18} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          <View className="rounded-lg border border-border bg-card p-4">
            <View className="flex-row items-start gap-3">
              <View className="h-10 w-10 items-center justify-center rounded-full border border-accent bg-background">
                <Radio size={19} color="#3F7B74" />
              </View>
              <View className="flex-1">
                <Text className="font-poppins-semibold text-base text-foreground">
                  Signal readout
                </Text>
                <Text className="mt-1 font-poppins text-sm text-muted-foreground">
                  {alert
                    ? `${alert.status} via ${alert.reason}`
                    : "No active alert"}
                </Text>
                <Text className="mt-2 font-poppins text-xs leading-5 text-muted-foreground">
                  {routeStatus}
                </Text>
                <Text className="font-poppins text-xs leading-5 text-muted-foreground">
                  {meshStatus}
                </Text>
              </View>
            </View>
          </View>

          <TriggerSettingsScreen />
          <SafeContactsScreen />
        </ScrollView>
      </MotiView>
    </View>
  );
}
