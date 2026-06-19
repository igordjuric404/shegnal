export type WatchSafetyMessage =
  | {
      type: "SOS";
      reason: "apple_watch";
      createdAt: string;
      watchMessageId: string;
    }
  | {
      type: "CHECK_IN";
      reason: "apple_watch";
      createdAt: string;
      watchMessageId: string;
    }
  | {
      type: "START_WALK";
      reason: "apple_watch";
      createdAt: string;
      watchMessageId: string;
    }
  | {
      type: "CANCEL_SOS";
      reason: "apple_watch";
      createdAt: string;
      watchMessageId: string;
    };

export type WatchTriggerStatus =
  | "not_configured"
  | "simulator"
  | "listening"
  | "triggered"
  | "error";

export class WatchTrigger {
  private seenIds = new Set<string>();
  private status: WatchTriggerStatus = "simulator";

  constructor(
    private handlers: {
      onSOS?: () => Promise<void> | void;
      onCheckIn?: () => Promise<void> | void;
      onStartWalk?: () => Promise<void> | void;
      onCancelSOS?: () => Promise<void> | void;
    } = {},
  ) {}

  async handleMessage(message: Partial<WatchSafetyMessage>) {
    if (!this.isValidMessage(message)) return false;
    if (this.seenIds.has(message.watchMessageId)) return false;
    this.seenIds.add(message.watchMessageId);
    this.status = "triggered";

    if (message.type === "SOS") await this.handlers.onSOS?.();
    if (message.type === "CHECK_IN") await this.handlers.onCheckIn?.();
    if (message.type === "START_WALK") await this.handlers.onStartWalk?.();
    if (message.type === "CANCEL_SOS") await this.handlers.onCancelSOS?.();
    return message.type === "SOS";
  }

  simulate(type: WatchSafetyMessage["type"] = "SOS"): WatchSafetyMessage {
    return {
      type,
      reason: "apple_watch",
      createdAt: new Date().toISOString(),
      watchMessageId: `watch-sim-${Date.now()}`,
    } as WatchSafetyMessage;
  }

  getStatus() {
    return this.status;
  }

  private isValidMessage(
    message: Partial<WatchSafetyMessage>,
  ): message is WatchSafetyMessage {
    return (
      message.reason === "apple_watch" &&
      typeof message.watchMessageId === "string" &&
      typeof message.createdAt === "string" &&
      ["SOS", "CHECK_IN", "START_WALK", "CANCEL_SOS"].includes(
        String(message.type),
      )
    );
  }
}
