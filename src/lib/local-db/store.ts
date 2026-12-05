import type { Database } from "@/integrations/supabase/types";
import { createPharmacyCatalogTables } from "./pharmacy-catalog";
import { createSeedDatabase } from "./seed";

export type TableName = keyof Database["public"]["Tables"];
export type Row = Record<string, unknown>;

export type LocalAccount = {
  id: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
};

export type LocalDatabase = {
  accounts: LocalAccount[];
  tables: Partial<Record<TableName, Row[]>>;
  sequences: { patient_number: number; visit_number: number };
};

export type ChangeEventType = "INSERT" | "UPDATE" | "DELETE";
export type TableChange = {
  table: TableName | "*";
  eventType: ChangeEventType;
};

export class LocalDbError extends Error {
  readonly code: string;

  constructor(message: string, code = "LOCAL_DB_ERROR") {
    super(message);
    this.name = "LocalDbError";
    this.code = code;
  }
}

const STORAGE_KEY = "brightward-clinic.local-db.v1";

const changeListeners = new Set<(change: TableChange) => void>();
let storageListenerInstalled = false;
let seeding: Promise<void> | null = null;

function browserStorage(): Storage {
  if (typeof window === "undefined") {
    throw new LocalDbError("Local storage is only available in the browser.");
  }
  return window.localStorage;
}

function writeDatabase(db: LocalDatabase): void {
  browserStorage().setItem(STORAGE_KEY, JSON.stringify(db));
}

async function ensureSeeded(): Promise<void> {
  if (browserStorage().getItem(STORAGE_KEY) !== null) return;
  seeding ??= createSeedDatabase()
    .then((db) => {
      if (browserStorage().getItem(STORAGE_KEY) === null) writeDatabase(db);
    })
    .finally(() => {
      seeding = null;
    });
  await seeding;
}

export async function readDatabase(): Promise<LocalDatabase> {
  await ensureSeeded();
  const db = JSON.parse(
    browserStorage().getItem(STORAGE_KEY) ?? "null",
  ) as LocalDatabase;
  // Browsers seeded before the pharmacy module existed receive its reference catalog once.
  if (db.tables.medicines === undefined) {
    Object.assign(
      db.tables,
      createPharmacyCatalogTables(new Date().toISOString()),
    );
    writeDatabase(db);
  }
  return db;
}

export function saveDatabase(db: LocalDatabase, changes: TableChange[]): void {
  writeDatabase(db);
  for (const change of changes) {
    for (const listener of changeListeners) listener(change);
  }
}

export function subscribeToChanges(
  listener: (change: TableChange) => void,
): () => void {
  changeListeners.add(listener);
  if (!storageListenerInstalled) {
    storageListenerInstalled = true;
    // Other browser tabs write the same key; treat their writes as a change to every table.
    window.addEventListener("storage", (event) => {
      if (event.key !== STORAGE_KEY) return;
      for (const current of changeListeners)
        current({ table: "*", eventType: "UPDATE" });
    });
  }
  return () => {
    changeListeners.delete(listener);
  };
}
