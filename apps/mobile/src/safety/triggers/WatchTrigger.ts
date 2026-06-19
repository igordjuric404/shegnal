export class WatchTrigger {
  handleMessage(message: { type?: string; reason?: string }) {
    return message.type === "SOS" || message.reason === "apple_watch";
  }

  simulate() {
    return { type: "SOS", reason: "apple_watch", createdAt: new Date().toISOString() };
  }
}
