import {
  Fingerprint,
  Link2,
  Mic,
  Power,
  Volume2,
  Watch,
} from "lucide-react-native";
import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { triggerRegistry } from "../triggers/TriggerRegistry";
import { TriggerDebugOverlay } from "../triggers/TriggerDebugOverlay";

export function TriggerSettingsScreen() {
  const [armed, setArmed] = useState(triggerRegistry.isArmed());
  const triggerRows = [
    {
      label: "Tap pattern",
      detail: "A private rhythm only you know",
      icon: Fingerprint,
    },
    { label: "Volume buttons", detail: "Three quick presses", icon: Volume2 },
    { label: "Voice phrase", detail: "Local phrase listener", icon: Mic },
    {
      label: "Action shortcut",
      detail: "Hardware shortcut handoff",
      icon: Link2,
    },
    {
      label: "Watch",
      detail: "Watch message and simulator path",
      icon: Watch,
    },
  ];

  const toggleArmed = () => {
    if (armed) triggerRegistry.disarm();
    else triggerRegistry.arm();
    setArmed(triggerRegistry.isArmed());
  };

  return (
    <View className="gap-3 rounded-lg border border-border bg-card p-4">
      <View className="flex-row items-start justify-between border-b border-border pb-3">
        <View className="flex-1 pr-3">
          <Text className="font-poppins text-xs uppercase text-muted-foreground">
            Trigger palette
          </Text>
          <Text className="font-poppins-extrabold text-xl text-foreground">
            Quiet gestures
          </Text>
        </View>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: armed }}
          accessibilityLabel="Arm discreet triggers"
          className={`min-h-11 min-w-24 flex-row items-center justify-center gap-2 rounded-full border px-4 ${
            armed ? "bg-primary" : "bg-foreground"
          }`}
          onPress={toggleArmed}
        >
          <Power size={16} color="#FFFFFF" />
          <Text className="font-poppins-semibold text-white">
            {armed ? "Armed" : "Arm"}
          </Text>
        </Pressable>
      </View>

      <View className="gap-2">
        {triggerRows.map((row) => {
          const RowIcon = row.icon;
          return (
            <View
              key={row.label}
              className="flex-row items-center gap-3 rounded-lg border border-muted bg-background p-3"
            >
              <View className="h-9 w-9 items-center justify-center rounded-full border border-secondary bg-secondary">
                <RowIcon size={17} color="#211523" />
              </View>
              <View className="flex-1">
                <Text className="font-poppins-semibold text-sm text-foreground">
                  {row.label}
                </Text>
                <Text className="font-poppins text-xs text-muted-foreground">
                  {row.detail}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
      <TriggerDebugOverlay />
    </View>
  );
}
