import { MeshEnvelope } from "../../types";
import { MeshTransport } from "./MeshTransport";

export class BridgefyTransport implements MeshTransport {
  name = "bridgefy";
  capability: MeshTransport["capability"] = "unavailable";
  async start(_onEnvelope: (envelope: MeshEnvelope) => void) {}
  async broadcast(_envelope: MeshEnvelope) {
    throw new Error(
      "BRIDGEFY_TRANSPORT_UNAVAILABLE: install and configure the native Bridgefy SDK before enabling this transport",
    );
  }
  async stop() {}
}
