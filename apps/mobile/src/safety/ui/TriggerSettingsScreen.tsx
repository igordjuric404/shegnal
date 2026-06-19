import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { triggerRegistry } from "../triggers/TriggerRegistry";
import { TriggerDebugOverlay } from "../triggers/TriggerDebugOverlay";

export function TriggerSettingsScreen() {
  const [armed, setArmed] = useState(triggerRegistry.isArmed());

  const toggleArmed = () => {
    if (armed) triggerRegistry.disarm();
    else triggerRegistry.arm();
    setArmed(triggerRegistry.isArmed());
  };

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between">
        <View>
          <Text className="font-semibold text-slate-900">
            Discreet triggers
          </Text>
          <Text className="text-xs text-slate-500">
            Tap pattern, volume, voice, shortcut, and watch simulator.
          </Text>
        </View>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: armed }}
          accessibilityLabel="Arm discreet triggers"
          className={`min-h-11 min-w-20 items-center justify-center rounded-md px-4 ${
            armed ? "bg-emerald-600" : "bg-slate-900"
          }`}
          onPress={toggleArmed}
        >
          <Text className="font-semibold text-white">
            {armed ? "Armed" : "Arm"}
          </Text>
        </Pressable>
      </View>
      <TriggerDebugOverlay />
    </View>
  );
}
