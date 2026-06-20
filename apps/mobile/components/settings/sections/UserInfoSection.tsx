import React from "react";
import { Text, View } from "react-native";

import { UserType } from "~/lib/types/user.type";

interface UserInfoSectionProps {
  user: UserType;
}

const UserInfoSection = ({ user }: UserInfoSectionProps) => {
  return (
    <View className="w-full overflow-hidden rounded-lg border border-primary bg-[#211523]">
      <View className="absolute -right-12 -top-12 h-36 w-36 rounded-full border border-secondary/40" />
      <View className="absolute right-8 top-8 h-24 w-24 rounded-full border border-accent/40" />
      <View className="p-4">
        <View className="flex-row items-start gap-4">
          <View className="h-20 w-20 items-center justify-center rounded-full border border-secondary bg-secondary">
            <Text className="font-poppins-extrabold text-4xl text-[#211523]">
              {user?.firstName?.[0] ?? "S"}
            </Text>
          </View>

          <View className="flex-1">
            <Text className="font-poppins text-[11px] uppercase text-[#D7CCDC]">
              Watch keeper
            </Text>
            <Text className="mt-1 font-poppins-extrabold text-2xl leading-7 text-[#F8F3EA]">
              {user?.firstName ?? "SheSafe"} {user?.lastName ?? "Member"}
            </Text>
            <Text className="mt-2 font-poppins text-xs leading-5 text-[#D7CCDC]">
              {user?.email ?? "No email on this device"}
            </Text>
          </View>
        </View>

        <View className="mt-4 border-t border-background/20 pt-3">
          <Text className="font-poppins-semibold text-sm leading-5 text-[#F8F3EA]">
            {user?.bio ? user.bio : "Private watch profile, ready for demo."}
          </Text>
          <Text className="mt-2 font-poppins text-xs text-[#D7CCDC]">
            Joined{" "}
            {user?.createdAt
              ? new Date(user.createdAt).toLocaleDateString()
              : "locally"}
          </Text>
        </View>
      </View>
    </View>
  );
};

export default UserInfoSection;
