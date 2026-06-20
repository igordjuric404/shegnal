import { useEffect } from "react";
import { AppState, Linking } from "react-native";

import { triggerRegistry } from "./TriggerRegistry";

export function SafetyDeepLinkHandler() {
  useEffect(() => {
    let mounted = true;

    const handleUrl = (url: string | null) => {
      if (!url) return;
      void triggerRegistry.shortcut
        .handleDeepLink(url)
        .catch((error: unknown) => {
          console.warn("Safety deep link failed", error);
        });
    };

    const pollNativeTrigger = () => {
      void triggerRegistry.shortcut
        .pollPendingNativeTrigger()
        .catch((error: unknown) => {
          console.warn("Native safety trigger polling failed", error);
        });
    };

    pollNativeTrigger();

    Linking.getInitialURL()
      .then((url) => {
        if (mounted) handleUrl(url);
      })
      .catch((error: unknown) => {
        console.warn("Initial safety deep link lookup failed", error);
      });

    const subscription = Linking.addEventListener("url", ({ url }) => {
      handleUrl(url);
    });

    const appStateSubscription = AppState.addEventListener(
      "change",
      (state) => {
        if (state === "active") pollNativeTrigger();
      },
    );

    return () => {
      mounted = false;
      subscription.remove();
      appStateSubscription.remove();
    };
  }, []);

  return null;
}
