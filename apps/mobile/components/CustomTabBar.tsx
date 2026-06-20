import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { MotiText, MotiView } from "moti";
import { Pressable } from "react-native";

import { Text } from "~/components/ui/text";

type ValidIcons = "home" | "settings";

interface TabBarIconProps {
  focused: boolean;
  iconName: ValidIcons;
  label: string;
}

const TabBarIcon = ({ focused, iconName, label }: TabBarIconProps) => {
  return (
    <MotiView
      className={`min-h-14 min-w-24 items-center justify-center gap-1 rounded-full px-4 ${
        focused ? "border border-primary bg-card" : ""
      }`}
      animate={{ scale: focused ? 1.02 : 1 }}
      transition={{ type: "spring", damping: 10 }}
    >
      <Ionicons
        name={focused ? iconName : `${iconName}-outline`}
        size={22}
        className={`${focused ? "text-primary" : "text-muted-foreground"}`}
      />
      <MotiText
        animate={{ opacity: 1, translateY: 0 }}
        transition={{ type: "timing", duration: 150 }}
      >
        <Text
          className={`text-xs ${focused ? "font-poppins-semibold text-primary" : "font-poppins-medium text-muted-foreground"}`}
        >
          {label}
        </Text>
      </MotiText>
    </MotiView>
  );
};

const CustomTabBar = ({ state, navigation }: BottomTabBarProps) => {
  return (
    <MotiView
      className="mx-4 mb-3 flex-row rounded-full border border-border bg-card/95 p-1 shadow-lg shadow-primary/10"
      from={{ translateY: 50 }}
      animate={{ translateY: 0 }}
      transition={{ type: "timing", duration: 300 }}
    >
      {state.routes.map((route, index) => {
        const isFocused = state.index === index;

        const onPress = () => {
          const event = navigation.emit({
            type: "tabPress",
            target: route.key,
            canPreventDefault: true,
          });

          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        let iconName: ValidIcons;
        let label: string;

        if (route.name === "home") {
          iconName = "home";
          label = "Watch";
        } else if (route.name === "(settings)") {
          iconName = "settings";
          label = "Device";
        } else {
          iconName = "home";
          label = route.name;
        }

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityLabel={`Open ${label}`}
            accessibilityState={isFocused ? { selected: true } : {}}
            className="flex-1 items-center justify-center"
            onPress={onPress}
          >
            <TabBarIcon focused={isFocused} iconName={iconName} label={label} />
          </Pressable>
        );
      })}
    </MotiView>
  );
};

export default CustomTabBar;
