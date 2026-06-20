import * as Application from "expo-application";
import { Settings } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import AccountSection from "~/components/settings/sections/AccountSection";
import AppSettingsSection from "~/components/settings/sections/AppSettingsSection";
import ProfileSection from "~/components/settings/sections/ProfileSection";
import SecuritySection from "~/components/settings/sections/SecuritySection";
import UserInfoSection from "~/components/settings/sections/UserInfoSection";
import { Muted } from "~/components/ui/typography";
import { useAuthContext } from "~/context/auth-context";

const SettingsScreen = () => {
  const { user } = useAuthContext();
  const [version, setVersion] = useState<string | null>("");

  useEffect(() => {
    const appVersion = Application.nativeApplicationVersion;
    setVersion(appVersion);
  }, []);

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-background">
      <ScrollView
        className="flex-1 px-5"
        contentContainerClassName="grow pb-28 pt-6"
        showsVerticalScrollIndicator={false}
      >
        <View className="mb-6 flex-row items-start justify-between border-b border-primary pb-5">
          <View>
            <Text className="font-poppins text-xs uppercase text-muted-foreground">
              Device signal
            </Text>
            <Text className="font-poppins-extrabold text-3xl text-foreground">
              Watch profile
            </Text>
            <Text className="mt-1 font-poppins text-sm text-muted-foreground">
              Device identity, trusted circle, and safety permissions
            </Text>
          </View>
          <View className="h-11 w-11 items-center justify-center rounded-full border border-secondary bg-secondary">
            <Settings size={21} color="#211523" />
          </View>
        </View>

        <View className="flex-1 gap-4">
          <UserInfoSection user={user} />

          <AppSettingsSection />

          <AccountSection />

          <ProfileSection />

          <SecuritySection />

          <View className="flex-1 items-center pt-2">
            <Muted className="text-xs">
              Version {version} | &copy; {new Date().getFullYear()}
            </Muted>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default SettingsScreen;
