import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { TouchableOpacity, View } from "react-native";

import { Separator } from "../ui/separator";
import { P, Small } from "../ui/typography";

interface SettingItemProps {
  title: string;
  description: string;
  iconName: keyof typeof Ionicons.glyphMap;
  iconBgColor?: string;
  iconColor?: string;
  rightIconName?: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  customClasses?: string;
  separator?: boolean;
}

const SettingItem = ({
  title,
  description,
  iconName,
  iconBgColor,
  iconColor = "color-primary",
  rightIconName = "chevron-forward",
  onPress,
  customClasses = "",
  separator = false,
}: SettingItemProps) => {
  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        className={`min-h-14 w-full rounded-lg border border-muted bg-background p-3 ${customClasses}`}
        activeOpacity={0.75}
        onPress={onPress}
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-1 flex-row items-center gap-3">
            <View
              className={`h-10 w-10 items-center justify-center rounded-full border border-secondary ${iconBgColor ?? "bg-secondary"}`}
            >
              <Ionicons name={iconName} size={21} className={iconColor} />
            </View>
            <View className="flex flex-col justify-between flex-1 mr-4">
              <P className="font-poppins-semibold">{title}</P>
              <Small className="flex-wrap font-poppins text-muted-foreground">
                {description}
              </Small>
            </View>
          </View>
          <View className="flex-shrink-0">
            <Ionicons
              name={rightIconName}
              size={20}
              className="color-foreground"
            />
          </View>
        </View>
      </TouchableOpacity>

      {separator && <Separator />}
    </>
  );
};

export default SettingItem;
