import {
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
  UserRound,
} from "lucide-react-native";
import React from "react";
import { Text, View } from "react-native";

import { safeContacts } from "../config";

export function SafeContactsScreen() {
  return (
    <View className="gap-3 rounded-lg border border-border bg-card p-4">
      <View className="flex-row items-start justify-between border-b border-border pb-3">
        <View>
          <Text className="font-poppins text-xs uppercase text-muted-foreground">
            Watch circle
          </Text>
          <Text className="font-poppins-extrabold text-xl text-foreground">
            Trusted constellation
          </Text>
        </View>
        <ShieldCheck size={20} color="#3F7B74" />
      </View>

      {safeContacts.map((contact) => (
        <View
          key={contact.id}
          className="rounded-lg border border-muted bg-background p-3"
        >
          <View className="flex-row items-center gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-full border border-secondary bg-secondary">
              <UserRound size={19} color="#211523" />
            </View>
            <View className="flex-1">
              <Text className="font-poppins-semibold text-base text-foreground">
                {contact.name}
              </Text>
              <View className="mt-1 flex-row flex-wrap gap-2">
                {contact.phone && (
                  <View className="flex-row items-center gap-1 rounded-full border border-border bg-card px-2 py-1">
                    <Phone size={12} color="#9E3B5A" />
                    <Text className="font-poppins text-[11px] text-muted-foreground">
                      SMS
                    </Text>
                  </View>
                )}
                {contact.email && (
                  <View className="flex-row items-center gap-1 rounded-full border border-border bg-card px-2 py-1">
                    <Mail size={12} color="#9E3B5A" />
                    <Text className="font-poppins text-[11px] text-muted-foreground">
                      Email
                    </Text>
                  </View>
                )}
                <View className="flex-row items-center gap-1 rounded-full border border-border bg-card px-2 py-1">
                  <MessageCircle size={12} color="#3F7B74" />
                  <Text className="font-poppins text-[11px] text-muted-foreground">
                    {contact.channels.length} channels
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}
