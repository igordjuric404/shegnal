import { Server as SocketIOServer } from "socket.io";

import { SafetyController } from "./controllers/safety.controller";
import { AnomalyService } from "./services/AnomalyService";
import { DeliveryGateway } from "./services/DeliveryGateway";
import { LiveKitTokenService } from "./services/LiveKitTokenService";

let safetyController: SafetyController | null = null;

export const initializeSafetyModules = (io: SocketIOServer) => {
  safetyController = new SafetyController(
    io,
    new DeliveryGateway(io),
    new AnomalyService(),
    new LiveKitTokenService(),
  );
};

export const getSafetyController = () => {
  if (!safetyController) {
    throw new Error("Safety modules are not initialized");
  }
  return safetyController;
};
