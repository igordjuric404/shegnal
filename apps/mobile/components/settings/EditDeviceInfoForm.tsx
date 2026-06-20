import { Ionicons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { memo, useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { ActivityIndicator, View } from "react-native";

import {
  DeviceInfoFormData,
  deviceInfoSchema,
  IoniconsName,
} from "~/lib/schemas/deviceInfoSchema";

import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Text } from "../ui/text";
import { P, Small } from "../ui/typography";

interface EditDeviceInfoFormProps {
  onSubmit: (data: DeviceInfoFormData) => void;
  isLoading: boolean;
  initialValues?: DeviceInfoFormData;
}

const ICONS: IoniconsName[] = [
  "phone-portrait-outline",
  "home-outline",
  "heart-outline",
  "accessibility-outline",
  "game-controller-outline",
  "umbrella-outline",
  "earth-outline",
  "paw-outline",
  "person-outline",
  "diamond-outline",
  "briefcase-outline",
  "flash-outline",
  "flower-outline",
  "happy-outline",
];

const EditDeviceInfoForm = ({
  onSubmit,
  isLoading,
  initialValues = {
    deviceName: "",
    deviceIcon: "phone-portrait-outline" as IoniconsName,
  },
}: EditDeviceInfoFormProps) => {
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
    watch,
  } = useForm<DeviceInfoFormData>({
    resolver: zodResolver(deviceInfoSchema),
    defaultValues: initialValues,
  });

  const selectedIcon = watch("deviceIcon");

  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  return (
    <View className="gap-5">
      <View className="gap-2">
        <Controller
          control={control}
          name="deviceName"
          render={({ field: { onChange, onBlur, value, ref } }) => (
            <View className="gap-2">
              <Label nativeID="deviceName">
                <Small className="font-poppins-semibold">Device name</Small>
              </Label>
              <Input
                ref={ref}
                className={`${errors.deviceName ? "border-2 border-destructive" : ""}`}
                aria-labelledby="deviceName"
                placeholder="Ana's iPhone"
                size="lg"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                editable={!isLoading}
                selectTextOnFocus={!isLoading}
              />

              {errors.deviceName && (
                <P className="text-sm text-destructive">
                  {errors.deviceName.message}
                </P>
              )}
            </View>
          )}
        />
      </View>

      <View className="gap-2">
        <Label nativeID="deviceIcon">
          <Small className="font-poppins-semibold">Device icon</Small>
        </Label>
        <Controller
          control={control}
          name="deviceIcon"
          render={({ field: { onChange } }) => (
            <View>
              <View className="flex-row flex-wrap gap-2">
                {ICONS.map((iconName) => (
                  <Button
                    key={iconName}
                    variant={selectedIcon === iconName ? "default" : "outline"}
                    size="icon"
                    accessibilityLabel={`Select ${iconName} device icon`}
                    className={`flex h-12 w-12 items-center justify-center ${
                      selectedIcon === iconName ? "bg-primary" : "bg-card"
                    }`}
                    aria-labelledby="deviceIcon"
                    onPress={() => onChange(iconName)}
                    disabled={isLoading}
                  >
                    <Ionicons
                      name={iconName}
                      size={24}
                      className={`${selectedIcon === iconName ? "color-primary-foreground" : "color-primary"}`}
                    />
                  </Button>
                ))}
              </View>

              {errors.deviceIcon && (
                <P className="text-sm text-destructive">
                  {errors.deviceIcon.message}
                </P>
              )}
            </View>
          )}
        />
      </View>

      <View className="mt-2">
        <Button
          onPress={handleSubmit(onSubmit)}
          disabled={isLoading || !isDirty}
          className="min-h-14 py-4"
        >
          {isLoading ? (
            <View className="flex-row items-center justify-center gap-2">
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text>Saving...</Text>
            </View>
          ) : (
            <Text>Save changes</Text>
          )}
        </Button>
      </View>
    </View>
  );
};

export default memo(EditDeviceInfoForm);
