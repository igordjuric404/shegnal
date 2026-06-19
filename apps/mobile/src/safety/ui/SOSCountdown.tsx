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
    <View className="rounded-md border border-red-200 bg-red-50 p-4">
      <Text className="text-lg font-semibold text-red-900">
        Sending SOS in {seconds}
      </Text>
      <Text className="mt-1 text-sm text-red-800">
        Audio will start one-way after confirmation.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cancel SOS countdown"
        className="mt-3 min-h-11 items-center justify-center rounded-md bg-white px-4"
        onPress={onCancel}
      >
        <Text className="font-semibold text-red-700">Cancel</Text>
      </Pressable>
    </View>
  );
}
