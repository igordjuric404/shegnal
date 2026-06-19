import { MeshEnvelope } from "../types";

class MeshStore {
  private seenIds = new Set<string>();
  private envelopes: MeshEnvelope[] = [];

  hasSeen(id: string) {
    return this.seenIds.has(id);
  }

  save(envelope: MeshEnvelope) {
    this.seenIds.add(envelope.id);
    this.envelopes.unshift(envelope);
  }

  all() {
    return [...this.envelopes];
  }
}

export const meshStore = new MeshStore();
