import { AlertApi } from "../alerts/AlertApi";
import { eventOutbox } from "../db/eventOutbox";
import { meshStore } from "../db/meshStore";
import { MeshEnvelope } from "../types";
import { isMeshEnvelopeExpired } from "./MeshEnvelope";
import { MockMeshTransport } from "./transports/MockMeshTransport";
import { MeshTransport } from "./transports/MeshTransport";
import { UnavailableMeshTransport } from "./transports/UnavailableMeshTransport";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class MeshService {
  constructor(
    private transport: MeshTransport = createDefaultMeshTransport(),
  ) {}

  async start() {
    await this.transport.start((envelope) => {
      this.handleEnvelope(envelope).catch((error) => {
        console.error("Mesh envelope handling failed", error);
      });
    });
  }

  async broadcast(envelope: MeshEnvelope) {
    meshStore.save(envelope);
    eventOutbox.add({ kind: "mesh", payload: envelope });
    await this.transport.broadcast(envelope);
  }

  async handleEnvelope(envelope: MeshEnvelope) {
    if (envelope.protocolVersion !== "safewalk.mesh.v1") return;
    if (isMeshEnvelopeExpired(envelope)) return;
    if (meshStore.hasSeen(envelope.id)) return;
    meshStore.save(envelope);

    try {
      await AlertApi.ingestMesh(envelope);
    } catch {
      eventOutbox.add({ kind: "mesh", payload: envelope });
    }

    if (envelope.hopCount < envelope.hopLimit) {
      await sleep(500 + Math.random() * 1500);
      await this.transport.broadcast({
        ...envelope,
        hopCount: envelope.hopCount + 1,
        relayPath: [...(envelope.relayPath ?? []), this.transport.name],
      });
    }
  }
}

export const meshService = new MeshService();

export function createDefaultMeshTransport(): MeshTransport {
  return process.env.EXPO_PUBLIC_SAFETY_MESH_TRANSPORT === "mock"
    ? new MockMeshTransport()
    : new UnavailableMeshTransport();
}
