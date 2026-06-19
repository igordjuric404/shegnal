export class LiveKitTokenService {
  createPublisherToken(alertId: string) {
    const roomName = `sos_${alertId}`;
    return {
      roomName,
      token: `demo.publisher.${alertId}`,
      grant: {
        roomJoin: true,
        room: roomName,
        canPublish: true,
        canSubscribe: false,
      },
    };
  }

  createSubscriberToken(alertId: string) {
    const roomName = `sos_${alertId}`;
    return {
      roomName,
      token: `demo.subscriber.${alertId}`,
      grant: {
        roomJoin: true,
        room: roomName,
        canPublish: false,
        canSubscribe: true,
      },
    };
  }
}
