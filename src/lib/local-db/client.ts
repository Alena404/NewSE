/**
 * Local stand-in for the Supabase client. It implements the part of supabase-js the clinic
 * screens use (table queries, the duplicate-patient RPC, auth, and realtime change channels)
 * on top of this browser's localStorage. To return to Supabase, point the imports back at
 * `@/integrations/supabase/client`; the call sites stay the same.
 */
import type { Database } from "@/integrations/supabase/types";
import { localAuth } from "./auth";
import { LocalTable, toLocalError, type LocalResult } from "./query";
import {
  readDatabase,
  subscribeToChanges,
  type LocalDatabase,
  type TableChange,
  type TableName,
} from "./store";

type Functions = Database["public"]["Functions"];
type DuplicateSearch = Functions["find_potential_duplicates"]["Args"];
type DuplicateMatch = Functions["find_potential_duplicates"]["Returns"][number];

type ChangeEventFilter = "*" | "INSERT" | "UPDATE" | "DELETE";
type ChangeFilter = {
  event?: ChangeEventFilter;
  schema?: string;
  table: TableName;
};
type ChangePayload = {
  schema: "public";
  table: string;
  eventType: "INSERT" | "UPDATE" | "DELETE";
};
type ChangeHandler = {
  filter: ChangeFilter;
  callback: (payload: ChangePayload) => void;
};

class LocalChannel {
  private readonly handlers: ChangeHandler[] = [];
  private stopListening: (() => void) | null = null;

  constructor(readonly topic: string) {}

  on(
    _type: "postgres_changes",
    filter: ChangeFilter,
    callback: (payload: ChangePayload) => void,
  ): this {
    this.handlers.push({ filter, callback });
    return this;
  }

  subscribe(): this {
    this.stopListening ??= subscribeToChanges((change) =>
      this.dispatch(change),
    );
    return this;
  }

  unsubscribe(): void {
    this.stopListening?.();
    this.stopListening = null;
  }

  private dispatch(change: TableChange): void {
    for (const { filter, callback } of this.handlers) {
      const tableMatches =
        change.table === "*" || change.table === filter.table;
      const eventMatches =
        !filter.event ||
        filter.event === "*" ||
        filter.event === change.eventType;
      if (tableMatches && eventMatches) {
        callback({
          schema: "public",
          table: change.table,
          eventType: change.eventType,
        });
      }
    }
  }
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

// Trigram similarity as pg_trgm computes it: shared trigrams over the union of both sets.
function trigrams(text: string): Set<string> {
  const grams = new Set<string>();
  for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    const padded = `  ${word} `;
    for (let index = 0; index < padded.length - 2; index += 1) {
      grams.add(padded.slice(index, index + 3));
    }
  }
  return grams;
}

function trigramSimilarity(left: string, right: string): number {
  const leftGrams = trigrams(left);
  const rightGrams = trigrams(right);
  if (leftGrams.size === 0 || rightGrams.size === 0) return 0;
  let shared = 0;
  for (const gram of leftGrams) {
    if (rightGrams.has(gram)) shared += 1;
  }
  return shared / (leftGrams.size + rightGrams.size - shared);
}

function findPotentialDuplicates(
  db: LocalDatabase,
  search: DuplicateSearch,
): DuplicateMatch[] {
  const phone = digitsOnly(search._phone);
  const firstName = search._first_name.trim().toLowerCase();
  const lastName = search._last_name.trim().toLowerCase();
  const fullName = `${firstName} ${lastName}`;

  const matches: DuplicateMatch[] = [];
  for (const patient of db.tables.patients ?? []) {
    if (search._exclude && patient["id"] === search._exclude) continue;

    const patientFirst = String(patient["first_name"] ?? "");
    const patientLast = String(patient["last_name"] ?? "");
    const sameTelephone =
      phone.length >= 8 && patient["phone_normalized"] === phone;
    const sameBirthDate = patient["date_of_birth"] === search._dob;
    const similarName =
      sameBirthDate &&
      trigramSimilarity(`${patientFirst} ${patientLast}`, fullName) > 0.45;
    if (!sameTelephone && !similarName) continue;

    const exactName =
      sameBirthDate &&
      patientFirst.toLowerCase() === firstName &&
      patientLast.toLowerCase() === lastName;
    matches.push({
      id: String(patient["id"]),
      patient_number: String(patient["patient_number"] ?? ""),
      first_name: patientFirst,
      last_name: patientLast,
      date_of_birth: String(patient["date_of_birth"] ?? ""),
      phone: String(patient["phone"] ?? ""),
      reason: sameTelephone
        ? "Same telephone number"
        : exactName
          ? "Same name and date of birth"
          : "Similar name and same date of birth",
    });
    if (matches.length === 10) break;
  }
  return matches;
}

async function rpcFindPotentialDuplicates(
  args: DuplicateSearch,
): Promise<LocalResult<DuplicateMatch[]>> {
  try {
    const db = await readDatabase();
    return {
      data: findPotentialDuplicates(db, args),
      error: null,
      count: null,
      status: 200,
      statusText: "OK",
    };
  } catch (error) {
    return {
      data: [],
      error: toLocalError(error),
      count: null,
      status: 400,
      statusText: "Bad Request",
    };
  }
}

export const supabase = {
  from<T extends TableName>(table: T): LocalTable<T> {
    return new LocalTable(table);
  },

  rpc(
    name: "find_potential_duplicates",
    args: DuplicateSearch,
  ): Promise<LocalResult<DuplicateMatch[]>> {
    if (name !== "find_potential_duplicates") {
      return Promise.resolve({
        data: [],
        error: toLocalError(
          new Error(`Function ${name} is not available in local storage mode.`),
        ),
        count: null,
        status: 404,
        statusText: "Not Found",
      });
    }
    return rpcFindPotentialDuplicates(args);
  },

  auth: localAuth,

  channel(topic: string): LocalChannel {
    return new LocalChannel(topic);
  },

  removeChannel(channel: LocalChannel): void {
    channel.unsubscribe();
  },
};
