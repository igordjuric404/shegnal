import { useMutation } from "@tanstack/react-query";
import { Link, useRouter } from "expo-router";
import React from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { loginMutationFunction } from "~/api/auth.api";
import AuthForm from "~/components/auth/AuthForm";
import { H2, P, Small } from "~/components/ui/typography";
import { useAuthContext } from "~/context/auth-context";
import { useDialog } from "~/context/dialog-context";
import { useErrorHandler } from "~/hooks/use-error-handler";
import { getPersistentDeviceId } from "~/lib/getDeviceInfo";
import { LoginFormData, RegisterFormData } from "~/lib/schemas/authSchema";
import { useAppStore } from "~/stores/app-store";

const LoginScreen = () => {
  const router = useRouter();
  const { openDialog } = useDialog();
  const { handleError } = useErrorHandler();
  const { refetch } = useAuthContext();
  const { setLoading } = useAppStore();
  const { mutateAsync: login, isPending: isLoading } = useMutation({
    mutationFn: loginMutationFunction,
  });

  const onSubmit = async (values: LoginFormData | RegisterFormData) => {
    try {
      const deviceId = await getPersistentDeviceId();
      const { data } = await login({
        email: values.email,
        password: (values as LoginFormData).password,
        deviceId: deviceId,
      });

      const { isEmailVerified, mfaRequired } = data;

      if (!isEmailVerified) {
        openDialog({
          type: "emailVerification",
          props: { email: values.email },
        });
        return;
      }

      if (mfaRequired) {
        openDialog({
          type: "loginMfa",
          props: { email: values.email },
        });
        return;
      }

      setLoading(true);
      refetch();

      router.replace("/home");
    } catch (error) {
      console.error("Error: ", error);

      const errorMessage = handleError(error);

      openDialog({
        type: "error",
        props: {
          title: "Error",
          description: errorMessage,
          onConfirmAction: () => {},
        },
      });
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
          contentContainerClassName="grow pb-8 pt-6"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="flex-1 justify-center">
            <View className="mb-8 gap-3">
              <View className="self-start rounded-full border border-secondary bg-secondary px-3 py-2">
                <Text className="font-poppins-semibold text-xs text-primary">
                  Return watch
                </Text>
              </View>
              <H2 className="border-0 pb-0 text-[42px] leading-[46px]">
                Sign in to the quiet signal.
              </H2>
              <P className="border-l-4 border-primary pl-4 font-poppins leading-6 text-muted-foreground">
                Private device, trusted circle, active watch.
              </P>
            </View>

            <AuthForm
              formType="login"
              isLoading={isLoading}
              onSubmit={onSubmit}
            />

            <View className="my-6 rounded-lg border border-border bg-card p-4">
              <Text className="font-poppins text-xs uppercase text-muted-foreground">
                Session signal
              </Text>
              <Text className="mt-1 font-poppins text-xs leading-5 text-muted-foreground">
                Protected session, trusted device, and private safety state.
              </Text>
            </View>

            <View className="pt-8">
              <Link href="/register">
                <Small className="text-center text-primary underline">
                  Don&#39;t have an account? Create one
                </Small>
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default LoginScreen;
