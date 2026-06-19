import React from "react";
import { Text, View } from "react-native";

import { SafeContact } from "../types";

export const demoContacts: SafeContact[] = [
  {
    id: "contact-mila",
    userId: "demo-user-ana",
    name: "Mila",
    phone: "+38160111222",
    email: "mila@example.com",
    telegramChatId: "demo-chat",
    whatsapp: "whatsapp:+38160111222",
    channels: [
      "socket",
      "push",
      "sms",
      "telegram",
      "whatsapp",
      "voice_call",
      "email",
    ],
    permissions: {
      canReceiveWarnings: true,
      canReceiveSOS: true,
      canRequestLocation: true,
      canAccessLiveAudioDuringSOS: true,
    },
  },
];

export function SafeContactsScreen() {
  return (
    <View className="gap-2">
      {demoContacts.map((contact) => (
        <View
          key={contact.id}
          className="rounded-md border border-slate-200 bg-white p-3"
        >
          <Text className="font-semibold text-slate-900">{contact.name}</Text>
          <Text className="text-sm text-slate-600">{contact.phone}</Text>
          <Text className="text-xs text-slate-500">
            Channels: {contact.channels.join(", ")}
          </Text>
        </View>
      ))}
    </View>
  );
}
