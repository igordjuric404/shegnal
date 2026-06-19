import { Socket } from "socket.io-client";

import { AlertApi } from "../alerts/AlertApi";
import { locationBeaconService } from "./LocationBeaconService";

export class LocationRequestService {
  private activeRequestIds = new Set<string>();
  private unsubscribeSocket: (() => void) | null = null;

  subscribeToSocketRequests(socket: Socket) {
    const listener = ({
      requestId,
    }: {
      requestId: string;
      expiresAt?: string;
    }) => {
      this.handleRequest(requestId).catch((error) => {
        console.error("Failed to fulfill location request", error);
      });
    };
    socket.on("location:request", listener);
    this.unsubscribeSocket = () => socket.off("location:request", listener);
  }

  subscribeToPushRequests() {
    return undefined;
  }

  async handleRequest(requestId: string) {
    if (this.activeRequestIds.has(requestId)) return null;
    this.activeRequestIds.add(requestId);
    try {
      const point = await locationBeaconService.getFreshPoint("fresh_request");
      await locationBeaconService.sendPoint(point);
      await AlertApi.fulfillLocationRequest(requestId, point.id);
      return point;
    } catch (error) {
      await AlertApi.failLocationRequest(
        requestId,
        error instanceof Error ? error.message : String(error),
      ).catch(() => undefined);
      throw error;
    } finally {
      this.activeRequestIds.delete(requestId);
    }
  }

  stop() {
    this.unsubscribeSocket?.();
    this.unsubscribeSocket = null;
  }
}

export const locationRequestService = new LocationRequestService();
