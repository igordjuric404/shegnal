import { Clock3, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

type Props = {
  onConfirm: () => void;
  onCancel: () => void;
};

export function SOSCountdown({ onConfirm, onCancel }: Props) {
  const [seconds, setSeconds] = useState(3);

  useEffect(() => {
    if (seconds === 0) {
      onConfirm();
      return;
    }
    const timer = setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [onConfirm, seconds]);

  return (
    <View className="border border-destructive bg-destructive/10 p-4">
      <View className="flex-row items-center gap-3">
        <View className="h-11 w-11 items-center justify-center rounded-none bg-destructive">
          <Clock3 size={21} color="#FFFFFF" />
        </View>
        <View className="flex-1">
          <Text className="font-poppins-semibold text-lg text-foreground">
            Sending SOS in {seconds}
          </Text>
          <Text className="mt-1 font-poppins text-sm leading-5 text-muted-foreground">
            One-way audio starts only after victim-side SOS confirmation.
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cancel SOS countdown"
        className="mt-4 min-h-12 flex-row items-center justify-center gap-2 border border-destructive bg-card px-4"
        onPress={onCancel}
      >
        <X size={18} color="#B4233A" />
        <Text className="font-poppins-semibold text-destructive">Cancel</Text>
      </Pressable>
    </View>
  );
}
