import { MeshEnvelope } from "../../types";

export interface MeshTransport {
  name: string;
  capability: "available" | "stub" | "unavailable";
  start(onEnvelope: (envelope: MeshEnvelope) => void): Promise<void>;
  broadcast(envelope: MeshEnvelope): Promise<void>;
  stop(): Promise<void>;
}
