import { Socket } from "socket.io-client";

import { AlertApi } from "../alerts/AlertApi";
import { locationBeaconService } from "./LocationBeaconService";

export class LocationRequestService {
  subscribeToSocketRequests(socket: Socket) {
    socket.on("location:request", ({ requestId }: { requestId: string }) => {
      this.handleRequest(requestId).catch((error) => {
        console.error("Failed to fulfill location request", error);
      });
    });
  }

  subscribeToPushRequests() {
    return undefined;
  }

  async handleRequest(requestId: string) {
    const point = await locationBeaconService.getFreshPoint("fresh_request");
    await AlertApi.postLocation(point);
    await AlertApi.fulfillLocationRequest(requestId, point.id);
    return point;
  }
}

export const locationRequestService = new LocationRequestService();
