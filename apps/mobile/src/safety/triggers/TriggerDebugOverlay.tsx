import { Activity, CheckCircle2, XCircle } from "lucide-react-native";
import React from "react";
import { Text, View } from "react-native";

import { triggerRegistry } from "./TriggerRegistry";

export function TriggerDebugOverlay() {
  const health = triggerRegistry.health();
  return (
    <View className="border border-muted bg-background p-3">
      <View className="mb-2 flex-row items-center gap-2 border-b border-muted pb-2">
        <Activity size={16} color="#3F7B74" />
        <Text className="font-poppins-semibold text-sm text-foreground">
          Mechanism ledger
        </Text>
      </View>
      {Object.entries(health).map(([name, value]) => (
        <View
          key={name}
          className="mt-2 min-h-8 flex-row items-center justify-between"
        >
          <Text className="font-poppins text-xs capitalize text-muted-foreground">
            {name.replace(/([A-Z])/g, " $1")}
          </Text>
          <View className="flex-row items-center gap-1">
            {value ? (
              <CheckCircle2 size={14} color="#276749" />
            ) : (
              <XCircle size={14} color="#B4233A" />
            )}
            <Text className="font-poppins-semibold text-xs text-foreground">
              {String(value)}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}
