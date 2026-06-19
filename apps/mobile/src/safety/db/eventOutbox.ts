import { AudioChunk, MeshEnvelope, SafetyAlert, SafetyLocationPoint } from "../types";

type OutboxRecord =
  | { kind: "location"; payload: SafetyLocationPoint }
  | { kind: "alert"; payload: SafetyAlert }
  | { kind: "mesh"; payload: MeshEnvelope }
  | { kind: "audio"; payload: AudioChunk };

class EventOutbox {
  private records: OutboxRecord[] = [];

  add(record: OutboxRecord) {
    this.records.unshift(record);
  }

  all() {
    return [...this.records];
  }

  byKind<T extends OutboxRecord["kind"]>(kind: T) {
    return this.records.filter((record) => record.kind === kind) as Extract<
      OutboxRecord,
      { kind: T }
    >[];
  }

  removeById(id: string) {
    this.records = this.records.filter((record) => {
      const payload = record.payload as { id?: string };
      return payload.id !== id;
    });
  }

  clear() {
    this.records = [];
  }
}

export const eventOutbox = new EventOutbox();
