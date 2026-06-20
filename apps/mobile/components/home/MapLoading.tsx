import React from "react";
import { ActivityIndicator, View } from "react-native";

import { Text } from "../ui/text";

const MapLoading = () => {
  return (
    <View className="z-10 h-28 w-64 items-center justify-center gap-3 rounded-lg border border-border bg-card/95 shadow-md shadow-primary/10">
      <ActivityIndicator size="large" className="color-primary" />
      <Text className="text-foreground">Preparing live map</Text>
    </View>
  );
};

export default MapLoading;
