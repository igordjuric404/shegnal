import { Link, Stack } from "expo-router";
import { AlertCircle } from "lucide-react-native";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Oops!" }} />
      <SafeAreaView className="flex-1 bg-background px-5">
        <View className="flex-1 justify-center">
          <View className="rounded-lg border border-border bg-card p-6 shadow-lg shadow-primary/10">
            <View className="h-12 w-12 items-center justify-center rounded-lg bg-secondary">
              <AlertCircle size={24} color="#9E3B5A" />
            </View>
            <Text className="mt-6 font-poppins-extrabold text-3xl text-foreground">
              Screen unavailable
            </Text>
            <Text className="mt-3 font-poppins text-base leading-6 text-muted-foreground">
              The link does not match an available SheSafe screen.
            </Text>
            <Link
              href="/"
              className="mt-6 min-h-14 rounded-lg bg-primary px-5 py-4 text-center font-poppins-semibold text-primary-foreground"
            >
              Return home
            </Link>
          </View>
        </View>
      </SafeAreaView>
    </>
  );
}
