import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { View } from "react-native";

import { Button } from "../ui/button";

interface MapControlsProps {
  onRecenter: () => void;
  onCompass: () => void;
}

const MapControls = ({ onRecenter, onCompass }: MapControlsProps) => (
  <View className="absolute right-5 top-4 z-10 gap-3">
    <Button
      accessibilityLabel="Recenter map on current location"
      className="flex h-12 w-12 items-center justify-center border border-primary bg-card shadow-sm shadow-primary/10"
      size="icon"
      onPress={onRecenter}
    >
      <Ionicons name="locate-outline" size={24} className="color-primary" />
    </Button>
    <Button
      accessibilityLabel="Reset map compass"
      className="flex h-12 w-12 items-center justify-center border border-primary bg-card shadow-sm shadow-primary/10"
      size="icon"
      onPress={onCompass}
    >
      <Ionicons name="compass-outline" size={24} className="color-primary" />
    </Button>
  </View>
);

export default MapControls;
