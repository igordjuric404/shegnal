import React from "react";
import { View } from "react-native";

import Logo from "~/assets/logo.svg";
import LogoDark from "~/assets/logo-black.svg";
import { useColorScheme } from "~/hooks/use-color-scheme";

import { Text } from "../ui/text";

const MapBrandBadge = () => {
  const { isDarkColorScheme } = useColorScheme();

  return (
    <View className="absolute top-4 left-5 z-10">
      <View className="flex-row items-center gap-2 border border-primary bg-card/95 p-2 shadow-sm shadow-primary/10">
        <>
          {isDarkColorScheme ? (
            <Logo width={32} height={32} />
          ) : (
            <LogoDark width={32} height={32} />
          )}
        </>

        <Text className="font-poppins-semibold text-primary">Folio map</Text>
      </View>
    </View>
  );
};

export default MapBrandBadge;
