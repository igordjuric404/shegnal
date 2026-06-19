import React from "react";
import { Text, View } from "react-native";

import { triggerRegistry } from "./TriggerRegistry";

export function TriggerDebugOverlay() {
  const health = triggerRegistry.health();
  return (
    <View className="rounded-md border border-slate-200 bg-white p-3">
      {Object.entries(health).map(([name, value]) => (
        <Text key={name} className="text-xs text-slate-700">
          {name}: {String(value)}
        </Text>
      ))}
    </View>
  );
}
