import { MeshEnvelope } from "../../types";
import { MeshTransport } from "./MeshTransport";

type Listener = (envelope: MeshEnvelope) => void;

export class MockMeshTransport implements MeshTransport {
  name = "mock_mesh";
  capability: MeshTransport["capability"] = "available";
  private listeners = new Set<Listener>();

  async start(onEnvelope: Listener) {
    this.listeners.add(onEnvelope);
  }

  async broadcast(envelope: MeshEnvelope) {
    this.listeners.forEach((listener) => listener(envelope));
  }

  async stop() {
    this.listeners.clear();
  }
}
