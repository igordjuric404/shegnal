import { MeshEnvelope } from "../../types";
import { MeshTransport } from "./MeshTransport";

export class UnavailableMeshTransport implements MeshTransport {
  name = "unavailable_mesh";
  capability: MeshTransport["capability"] = "unavailable";

  async start(_onEnvelope: (envelope: MeshEnvelope) => void) {}

  async broadcast(_envelope: MeshEnvelope) {
    throw new Error(
      "MESH_TRANSPORT_UNAVAILABLE: configure EXPO_PUBLIC_SAFETY_MESH_TRANSPORT=mock for demo or install a native mesh transport",
    );
  }

  async stop() {}
}
