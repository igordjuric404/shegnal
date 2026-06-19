import { MeshEnvelope } from "../../types";
import { MeshTransport } from "./MeshTransport";

export class BridgefyTransport implements MeshTransport {
  name = "bridgefy";
  capability: MeshTransport["capability"] = "stub";
  async start(_onEnvelope: (envelope: MeshEnvelope) => void) {}
  async broadcast(_envelope: MeshEnvelope) {
    throw new Error("Bridgefy SDK key/native setup is not configured in this demo build");
  }
  async stop() {}
}
