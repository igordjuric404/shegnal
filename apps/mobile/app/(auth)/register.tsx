import { useMutation } from "@tanstack/react-query";
import { Link, useRouter } from "expo-router";
import React from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { registerMutationFunction } from "~/api/auth.api";
import AuthForm from "~/components/auth/AuthForm";
import { H2, P, Small } from "~/components/ui/typography";
import { useDialog } from "~/context/dialog-context";
import { useErrorHandler } from "~/hooks/use-error-handler";
import { LoginFormData, RegisterFormData } from "~/lib/schemas/authSchema";

const RegisterScreen = () => {
  const router = useRouter();
  const { openDialog } = useDialog();
  const { handleError } = useErrorHandler();
  const { mutateAsync: register, isPending: isLoading } = useMutation({
    mutationFn: registerMutationFunction,
  });

  const onSubmit = async (values: LoginFormData | RegisterFormData) => {
    try {
      await register(values as RegisterFormData);

      openDialog({
        type: "success",
        props: {
          title: "Check Your Email",
          description: "We've sent a verification email to your address.",
          confirmText: "Back to Login",
          onConfirmAction: () => {
            router.replace("/login");
          },
        },
      });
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
                  First watch
                </Text>
              </View>
              <H2 className="border-0 pb-0 text-[42px] leading-[46px]">
                Begin with a trusted device.
              </H2>
              <P className="border-l-4 border-primary pl-4 font-poppins leading-6 text-muted-foreground">
                Create the private identity behind the quiet watch.
              </P>
            </View>

            <AuthForm
              formType="register"
              isLoading={isLoading}
              onSubmit={onSubmit}
            />

            <View className="my-6 rounded-lg border border-border bg-card p-4">
              <Text className="font-poppins text-xs uppercase text-muted-foreground">
                Verification signal
              </Text>
              <Text className="mt-1 font-poppins text-xs leading-5 text-muted-foreground">
                New accounts receive an email confirmation before safety state
                becomes available.
              </Text>
            </View>

            <View className="pt-8">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Return to sign in"
                onPress={() => {
                  router.back();
                }}
              >
                <Small className="text-center text-primary underline">
                  Already have an account? Sign in
                </Small>
              </Pressable>
            </View>
          </View>

          <View className="flex-row items-center justify-center pt-10">
            <P className="text-center text-xs leading-5 text-muted-foreground">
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
            </P>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default RegisterScreen;
