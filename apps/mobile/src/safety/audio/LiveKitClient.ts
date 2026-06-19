export class LiveKitClient {
  private connectedRoom: string | null = null;

  async connect(roomName: string, _token: string) {
    this.connectedRoom = roomName;
  }

  async publishMicrophone() {
    if (!this.connectedRoom) {
      throw new Error("LiveKit room is not connected");
    }
  }

  async disconnect() {
    this.connectedRoom = null;
  }
}
