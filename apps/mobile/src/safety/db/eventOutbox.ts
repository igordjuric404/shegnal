import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  AudioChunk,
  MeshEnvelope,
  SafetyAlert,
  SafetyLocationPoint,
} from "../types";

type OutboxRecord =
  | { kind: "location"; payload: SafetyLocationPoint }
  | { kind: "alert"; payload: SafetyAlert }
  | { kind: "mesh"; payload: MeshEnvelope }
  | { kind: "audio"; payload: AudioChunk };

const storageKey = "safewalk.eventOutbox.v1";

class EventOutbox {
  private records: OutboxRecord[] = [];
  private hydrated = false;
  private lastError: string | null = null;

  async hydrate() {
    if (this.hydrated) return;
    try {
      const raw = await AsyncStorage.getItem(storageKey);
      this.records = raw ? (JSON.parse(raw) as OutboxRecord[]) : [];
      this.lastError = null;
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error);
      this.records = [];
    } finally {
      this.hydrated = true;
    }
  }

  add(record: OutboxRecord) {
    this.records = [
      record,
      ...this.records.filter(
        (existing) => this.recordId(existing) !== this.recordId(record),
      ),
    ];
    this.persistSoon();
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
    this.records = this.records.filter(
      (record) => this.recordId(record) !== id,
    );
    this.persistSoon();
  }

  clear() {
    this.records = [];
    this.persistSoon();
  }

  getLastError() {
    return this.lastError;
  }

  private recordId(record: OutboxRecord) {
    const payload = record.payload as { id?: string; alertId?: string };
    return payload.id ?? payload.alertId ?? JSON.stringify(payload);
  }

  private persistSoon() {
    AsyncStorage.setItem(storageKey, JSON.stringify(this.records)).catch(
      (error: unknown) => {
        this.lastError = error instanceof Error ? error.message : String(error);
      },
    );
  }
}

export const eventOutbox = new EventOutbox();
