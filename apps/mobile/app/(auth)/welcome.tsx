import {
  LockKeyhole,
  MapPinned,
  Radio,
  ShieldCheck,
} from "lucide-react-native";
import { Link, useRouter } from "expo-router";
import { MotiView } from "moti";
import React from "react";
import { BackHandler, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import LogoDark from "~/assets/logo-black.svg";
import Logo from "~/assets/logo.svg";
import AppExitAlert from "~/components/AppExitAlert";
import { Button } from "~/components/ui/button";
import { useColorScheme } from "~/hooks/use-color-scheme";

const WelcomeScreen = () => {
  const { isDarkColorScheme } = useColorScheme();
  const router = useRouter();

  const handleExit = React.useCallback(() => {
    BackHandler.exitApp();
  }, []);

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        contentContainerClassName="grow px-5 pb-8 pt-6"
        showsVerticalScrollIndicator={false}
      >
        <View className="flex-1 justify-between">
          <MotiView
            from={{ opacity: 0, translateY: -20 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: "timing", duration: 800 }}
            className="w-full"
          >
            <View className="flex-row items-start justify-between">
              <View className="flex-row items-center gap-3">
                <View className="h-12 w-12 items-center justify-center rounded-full border border-primary bg-primary">
                  {isDarkColorScheme ? (
                    <LogoDark width={28} height={28} />
                  ) : (
                    <Logo width={28} height={28} />
                  )}
                </View>
                <View>
                  <Text className="font-poppins-semibold text-lg text-foreground">
                    SheSafe
                  </Text>
                  <Text className="font-poppins text-xs text-muted-foreground">
                    Night watch edition
                  </Text>
                </View>
              </View>
              <View className="rounded-full border border-accent bg-accent px-3 py-2">
                <Text className="font-poppins-semibold text-xs text-accent-foreground">
                  Quiet mode
                </Text>
              </View>
            </View>
          </MotiView>

          <MotiView
            from={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "timing", duration: 800, delay: 300 }}
            className="mt-12"
          >
            <View className="overflow-hidden rounded-lg border border-primary bg-[#211523] p-4 shadow-lg shadow-primary/10">
              <View className="h-60 overflow-hidden">
                <View className="absolute -right-8 -top-10 h-48 w-48 rounded-full border border-secondary/50" />
                <View className="absolute right-12 top-10 h-28 w-28 rounded-full border border-accent/60" />
                <View className="absolute left-8 top-24 h-px w-52 rotate-[-18deg] bg-accent/70" />
                <View className="absolute left-16 top-16 h-px w-40 rotate-[22deg] bg-secondary/70" />
                <View className="absolute left-8 top-20 h-4 w-4 rounded-full bg-primary" />
                <View className="absolute right-24 top-14 h-3 w-3 rounded-full bg-secondary" />
                <View className="absolute bottom-20 right-16 h-5 w-5 rounded-full border-2 border-background bg-accent" />
                <View className="absolute bottom-6 left-6 right-6 rounded-lg border border-background/20 bg-[#2B1A2F]/95 p-4">
                  <Text className="font-poppins text-[10px] uppercase text-[#D7CCDC]">
                    Private signal
                  </Text>
                  <View className="mt-2 flex-row items-center justify-between">
                    <Text className="font-poppins-extrabold text-2xl text-[#F8F3EA]">
                      Watch is live.
                    </Text>
                    <Radio size={22} color="#7DBDB5" />
                  </View>
                </View>
              </View>
            </View>

            <Text className="mt-8 font-poppins-extrabold text-[42px] leading-[46px] text-foreground">
              A quiet signal for the walk home.
            </Text>
            <Text className="mt-4 border-l-4 border-primary pl-4 font-poppins text-base leading-6 text-muted-foreground">
              Sparse location, discreet triggers, and trusted visibility without
              turning safety into a dashboard.
            </Text>

            <View className="mt-7 border-y border-border py-3">
              {[
                {
                  label: "Sparse map signal",
                  icon: MapPinned,
                },
                {
                  label: "Discreet SOS paths",
                  icon: ShieldCheck,
                },
                {
                  label: "Trusted circle",
                  icon: LockKeyhole,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <View
                    key={item.label}
                    className="min-h-11 flex-row items-center gap-3 border-b border-muted py-2 last:border-b-0"
                  >
                    <View className="h-9 w-9 items-center justify-center rounded-full border border-secondary bg-secondary">
                      <Icon size={17} color="#211523" />
                    </View>
                    <Text className="flex-1 font-poppins-semibold text-sm text-foreground">
                      {item.label}
                    </Text>
                  </View>
                );
              })}
            </View>

            <MotiView
              from={{ opacity: 0, translateY: 20 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{ type: "timing", duration: 600, delay: 600 }}
              className="mt-8 gap-3"
            >
              <Button
                accessibilityLabel="Track this device"
                className="min-h-14 flex-row gap-2"
                onPress={() => router.navigate("/login")}
              >
                <MapPinned size={20} color="#FFFFFF" />
                <Text className="font-poppins-semibold text-primary-foreground">
                  Track this device
                </Text>
              </Button>

              <Button
                accessibilityLabel="Create a SheSafe account"
                variant="outline"
                className="min-h-14 flex-row gap-2"
                onPress={() => router.navigate("/register")}
              >
                <ShieldCheck size={20} color="#9E3B5A" />
                <Text className="font-poppins-semibold text-primary">
                  Create account
                </Text>
              </Button>
            </MotiView>
          </MotiView>

          <MotiView
            from={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ type: "timing", duration: 800, delay: 1000 }}
            className="mt-10 flex-row items-center justify-center"
          >
            <Text className="text-center font-poppins text-xs leading-5 text-muted-foreground">
              By continuing, you agree to our{" "}
              <Link
                href={`${process.env.EXPO_PUBLIC_WEB_APP_URL}/terms`}
                className="font-poppins-semibold text-primary underline"
              >
                Terms
              </Link>{" "}
              &{" "}
              <Link
                href={`${process.env.EXPO_PUBLIC_WEB_APP_URL}/privacy`}
                className="font-poppins-semibold text-primary underline"
              >
                Privacy Policy
              </Link>
            </Text>
          </MotiView>
        </View>
      </ScrollView>
      <AppExitAlert onExit={handleExit} />
    </SafeAreaView>
  );
};

export default WelcomeScreen;
