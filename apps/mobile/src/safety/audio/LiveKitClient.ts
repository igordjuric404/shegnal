export interface LiveKitPublisherAdapter {
  connect(url: string, token: string, roomName: string): Promise<void>;
  publishMicrophone(): Promise<void>;
  disconnect(): Promise<void>;
  isConnected(): boolean;
}

class UnsupportedLiveKitAdapter implements LiveKitPublisherAdapter {
  connect(): Promise<void> {
    return Promise.reject(
      new Error(
        "LIVEKIT_SDK_UNAVAILABLE: install and configure @livekit/react-native for device audio streaming",
      ),
    );
  }

  publishMicrophone(): Promise<void> {
    return Promise.reject(new Error("LIVEKIT_SDK_UNAVAILABLE"));
  }

  disconnect(): Promise<void> {
    return Promise.resolve();
  }

  isConnected() {
    return false;
  }
}

export class LiveKitClient {
  constructor(
    private adapter: LiveKitPublisherAdapter = new UnsupportedLiveKitAdapter(),
  ) {}

  async connect(
    roomName: string,
    token: string,
    url = process.env.EXPO_PUBLIC_LIVEKIT_URL,
  ) {
    if (!url) throw new Error("LIVEKIT_URL_NOT_CONFIGURED");
    await this.adapter.connect(url, token, roomName);
  }

  async publishMicrophone() {
    await this.adapter.publishMicrophone();
  }

  async disconnect() {
    await this.adapter.disconnect();
  }

  isConnected() {
    return this.adapter.isConnected();
  }
}
