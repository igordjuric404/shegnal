import { Ionicons } from "@expo/vector-icons";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ToastAndroid,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { editDeviceMutationFunction } from "~/api/device.api";
import EditDeviceInfoForm from "~/components/settings/EditDeviceInfoForm";
import { Button } from "~/components/ui/button";
import { useDevice } from "~/hooks/use-device";
import {
  DeviceInfoFormData,
  IoniconsName,
} from "~/lib/schemas/deviceInfoSchema";

const EditDeviceInfoScreen = () => {
  const { data: initialDeviceInfo, isLoading, deviceId, refetch } = useDevice();
  const { mutateAsync: EditDeviceInfo, isPending: isEditing } = useMutation({
    mutationFn: editDeviceMutationFunction,
  });
  const router = useRouter();

  const onSubmit = async (data: DeviceInfoFormData) => {
    try {
      await EditDeviceInfo({
        deviceId: deviceId as string,
        data: {
          deviceName: data.deviceName,
          deviceIcon: data.deviceIcon,
        },
      });

      refetch();

      ToastAndroid.show("Device information updated", ToastAndroid.SHORT);

      router.back();
    } catch (error) {
      Alert.alert("Error", "Failed to update device information");
      console.error(error);
    }
  };

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-background">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={10}
        className="flex-1"
      >
        <ScrollView
          className="px-5"
          contentContainerClassName="grow pb-8 pt-4"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="flex-row items-center gap-3 pb-8">
            <Button
              variant="ghost"
              size="icon"
              accessibilityLabel="Back to settings"
              className="flex items-center justify-center border border-border bg-card"
              onPress={() => router.back()}
            >
              <Ionicons name="arrow-back" size={24} className="color-primary" />
            </Button>
            <View className="flex-1">
              <Text className="font-poppins-extrabold text-3xl text-foreground">
                Device details
              </Text>
              <Text className="mt-1 font-poppins text-sm text-muted-foreground">
                Name and icon shown to trusted contacts
              </Text>
            </View>
          </View>

          <View className="flex-1 rounded-lg border border-border bg-card p-4 shadow-sm shadow-primary/10">
            <EditDeviceInfoForm
              isLoading={isLoading || isEditing}
              initialValues={{
                deviceIcon: initialDeviceInfo?.deviceIcon as IoniconsName,
                deviceName: initialDeviceInfo?.deviceName as string,
              }}
              onSubmit={onSubmit}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default EditDeviceInfoScreen;
