import type { Row } from "../local-db/store";

export type OutboxOperationKind = "INSERT" | "UPDATE" | "DELETE";

export type OutboxDraft = {
  operation: OutboxOperationKind;
  table_name: string;
  record_id: string | null;
  payload: Row;
  user_id: string | null;
};

export type OutboxEntry = OutboxDraft & {
  operation_id: string;
  device_id: string;
  created_at: string;
  status: "pending";
};

const OUTBOX_STORAGE_KEY = "brightward.offline-outbox";
const DEVICE_STORAGE_KEY = "brightward.device-id";
const NO_PENDING_OPERATIONS: OutboxEntry[] = [];

const listeners = new Set<() => void>();
let snapshot: OutboxEntry[] | null = null;

// crypto.randomUUID is unavailable outside secure contexts, which clinic tablets on a local
// network can easily be. The fallback only needs to be unique per device, not cryptographic.
function newId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
  );
}

function readStoredOutbox(): OutboxEntry[] {
  try {
    const raw = window.localStorage.getItem(OUTBOX_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as OutboxEntry[]) : NO_PENDING_OPERATIONS;
  } catch {
    return NO_PENDING_OPERATIONS;
  }
}

function deviceId(): string {
  const existing = window.localStorage.getItem(DEVICE_STORAGE_KEY);
  if (existing) return existing;
  const created = newId();
  window.localStorage.setItem(DEVICE_STORAGE_KEY, created);
  return created;
}

function publish(next: OutboxEntry[]): void {
  snapshot = next;
  window.localStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(next));
  listeners.forEach((listener) => listener());
}

// The snapshot is cached so useSyncExternalStore sees a stable reference between changes.
export function getPendingOperations(): OutboxEntry[] {
  if (typeof window === "undefined") return NO_PENDING_OPERATIONS;
  snapshot ??= readStoredOutbox();
  return snapshot;
}

export function enqueueWrites(drafts: OutboxDraft[]): void {
  if (drafts.length === 0 || typeof window === "undefined") return;
  const device_id = deviceId();
  const created_at = new Date().toISOString();
  const entries: OutboxEntry[] = drafts.map((draft) => ({
    ...draft,
    operation_id: newId(),
    device_id,
    created_at,
    status: "pending",
  }));
  publish([...getPendingOperations(), ...entries]);
}

export function subscribeToOutbox(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
