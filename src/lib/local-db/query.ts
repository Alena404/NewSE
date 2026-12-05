import type { Database } from "@/integrations/supabase/types";
import { getCurrentUserId } from "./auth";
import { enqueueWrites, type OutboxDraft } from "../offline/outbox";
import { recordRowAudit, withAuditChange } from "./audit";
import {
  applyInsertRules,
  applyUpdateRules,
  assertUniqueConstraints,
  definedValues,
  type RuleContext,
} from "./rules";
import {
  LocalDbError,
  readDatabase,
  saveDatabase,
  type LocalDatabase,
  type Row,
  type TableChange,
  type TableName,
} from "./store";

type Schema = Database["public"]["Tables"];
type RowOf<T extends TableName> = Schema[T]["Row"];
type InsertOf<T extends TableName> = Schema[T]["Insert"];
type UpdateOf<T extends TableName> = Schema[T]["Update"];

export type LocalError = {
  message: string;
  code: string;
  details: null;
  hint: null;
};
export type LocalResult<TData> = {
  data: TData;
  error: LocalError | null;
  count: number | null;
  status: number;
  statusText: string;
};

type Predicate = (row: Row) => boolean;
type OrderSpec = { column: string; ascending: boolean };
type Mutation =
  | { kind: "insert"; rows: Row[] }
  | { kind: "update"; values: Row }
  | { kind: "delete" };
type SingleMode = "many" | "one" | "maybe";
export type SelectOptions<H extends boolean> = { count?: "exact"; head?: H };
type SelectResult<T extends TableName, H extends boolean> = H extends true
  ? null
  : RowOf<T>[];

type QueryState = {
  table: TableName;
  mutation: Mutation | null;
  predicates: Predicate[];
  orders: OrderSpec[];
  limit: number | null;
  columns: string[] | null;
  countExact: boolean;
  head: boolean;
  returnsRows: boolean;
  single: SingleMode;
};

type Outcome = { rows: Row[]; changes: TableChange[]; count: number | null };

function createState(table: TableName, mutation: Mutation | null): QueryState {
  return {
    table,
    mutation,
    predicates: [],
    orders: [],
    limit: null,
    columns: null,
    countExact: false,
    head: false,
    returnsRows: mutation === null,
    single: "many",
  };
}

export function toLocalError(error: unknown): LocalError {
  if (error instanceof LocalDbError) {
    return {
      message: error.message,
      code: error.code,
      details: null,
      hint: null,
    };
  }
  const message =
    error instanceof Error ? error.message : "Local storage request failed.";
  return { message, code: "LOCAL_DB_ERROR", details: null, hint: null };
}

export class LocalQuery<T extends TableName, TData> implements PromiseLike<
  LocalResult<TData>
> {
  constructor(private readonly state: QueryState) {}

  eq(column: string, value: unknown): this {
    return this.where((row) => row[column] === value);
  }

  neq(column: string, value: unknown): this {
    return this.where((row) => row[column] !== value);
  }

  in(column: string, values: readonly unknown[]): this {
    return this.where((row) => values.includes(row[column]));
  }

  gt(column: string, value: unknown): this {
    return this.compareWith(column, value, (difference) => difference > 0);
  }

  gte(column: string, value: unknown): this {
    return this.compareWith(column, value, (difference) => difference >= 0);
  }

  lt(column: string, value: unknown): this {
    return this.compareWith(column, value, (difference) => difference < 0);
  }

  lte(column: string, value: unknown): this {
    return this.compareWith(column, value, (difference) => difference <= 0);
  }

  order(column: string, options?: { ascending?: boolean }): this {
    this.state.orders.push({ column, ascending: options?.ascending ?? true });
    return this;
  }

  limit(count: number): this {
    this.state.limit = count;
    return this;
  }

  select<H extends boolean = false>(
    columns?: string,
    options?: SelectOptions<H>,
  ): LocalQuery<T, SelectResult<T, H>> {
    this.state.columns = parseColumns(columns);
    this.state.countExact = options?.count === "exact";
    this.state.head = options?.head === true;
    this.state.returnsRows = true;
    return this as unknown as LocalQuery<T, SelectResult<T, H>>;
  }

  single(): LocalQuery<T, RowOf<T>> {
    this.state.single = "one";
    return this as unknown as LocalQuery<T, RowOf<T>>;
  }

  maybeSingle(): LocalQuery<T, RowOf<T> | null> {
    this.state.single = "maybe";
    return this as unknown as LocalQuery<T, RowOf<T> | null>;
  }

  then<TResult1 = LocalResult<TData>, TResult2 = never>(
    onfulfilled?:
      ((value: LocalResult<TData>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return executeQuery(this.state)
      .then((result) => result as LocalResult<TData>)
      .then(onfulfilled, onrejected);
  }

  private where(predicate: Predicate): this {
    this.state.predicates.push(predicate);
    return this;
  }

  private compareWith(
    column: string,
    value: unknown,
    accept: (difference: number) => boolean,
  ): this {
    return this.where((row) => {
      const cell = row[column];
      return (
        cell !== null &&
        cell !== undefined &&
        value !== null &&
        value !== undefined &&
        accept(compareForFilter(cell, value))
      );
    });
  }
}

export class LocalTable<T extends TableName> {
  constructor(private readonly table: T) {}

  select<H extends boolean = false>(
    columns?: string,
    options?: SelectOptions<H>,
  ): LocalQuery<T, SelectResult<T, H>> {
    return new LocalQuery<T, RowOf<T>[]>(createState(this.table, null)).select(
      columns,
      options,
    );
  }

  insert(values: InsertOf<T> | InsertOf<T>[]): LocalQuery<T, null> {
    const list: unknown[] = Array.isArray(values) ? values : [values];
    return new LocalQuery<T, null>(
      createState(this.table, { kind: "insert", rows: list.map(toRow) }),
    );
  }

  update(values: UpdateOf<T>): LocalQuery<T, null> {
    return new LocalQuery<T, null>(
      createState(this.table, { kind: "update", values: toRow(values) }),
    );
  }

  delete(): LocalQuery<T, null> {
    return new LocalQuery<T, null>(createState(this.table, { kind: "delete" }));
  }
}

function toRow(value: unknown): Row {
  return definedValues(value as Row);
}

async function executeQuery(state: QueryState): Promise<LocalResult<unknown>> {
  try {
    const db = await readDatabase();
    const ctx: RuleContext = {
      db,
      userId: getCurrentUserId(),
      now: new Date().toISOString(),
    };
    const outcome = run(db, state, ctx);

    if (outcome.changes.length > 0) {
    saveDatabase(db, outcome.changes);
    enqueueWrites(outboxDrafts(state, outcome.rows, ctx.userId));
  }

    // Shaping runs after the write so a `.single()` mismatch still reports the change that happened.
    return {
      data: shapeData(outcome.rows, state),
      error: null,
      count: outcome.count,
      status: 200,
      statusText: "OK",
    };
  } catch (error) {
    return {
      data: null,
      error: toLocalError(error),
      count: null,
      status: 400,
      statusText: "Bad Request",
    };
  }
}

function outboxDrafts(state: QueryState, rows: Row[], userId: string | null): OutboxDraft[] {
    const kind = state.mutation?.kind;
    if (kind !== "insert" && kind !== "update" && kind !== "delete") return [];
    const operation = kind === "insert" ? "INSERT" : kind === "update" ? "UPDATE" : "DELETE";
    return rows.map((row) => ({
      operation,
      table_name: state.table,
      record_id: typeof row["id"] === "string" ? row["id"] : null,
      payload: { ...row },
      user_id: userId,
    }));
  }

  function run(db: LocalDatabase, state: QueryState, ctx: RuleContext): Outcome {
  const { table, mutation } = state;
  const rows = (db.tables[table] ??= []);
  const matches = (row: Row) =>
    state.predicates.every((predicate) => predicate(row));

  if (mutation === null) {
    const matched = rows.filter(matches);
    const ordered = orderRows(matched, state.orders);
    return {
      rows: state.limit === null ? ordered : ordered.slice(0, state.limit),
      changes: [],
      count: state.countExact ? matched.length : null,
    };
  }

  if (mutation.kind === "insert") {
    const inserted: Row[] = [];
    for (const input of mutation.rows) {
      const row = applyInsertRules(table, input, ctx);
      assertUniqueConstraints(table, row, db, null);
      rows.push(row);
      inserted.push(row);
      recordRowAudit(db, table, "INSERT", null, row, ctx.userId, ctx.now);
    }
    return {
      rows: inserted,
      changes: withAuditChange(table, inserted.map(() => change(table, "INSERT"))),
      count: null,
    };
  }

  if (mutation.kind === "update") {
    const updated: Row[] = [];
    for (const before of rows.filter(matches)) {
      const after = applyUpdateRules(
        table,
        before,
        { ...before, ...mutation.values },
        ctx,
      );
      assertUniqueConstraints(table, after, db, before);
      rows[rows.indexOf(before)] = after;
      updated.push(after);
      recordRowAudit(db, table, "UPDATE", before, after, ctx.userId, ctx.now);
    }
    return {
      rows: updated,
      changes: withAuditChange(table, updated.map(() => change(table, "UPDATE"))),
      count: null,
    };
  }

  const removed = rows.filter(matches);
  db.tables[table] = rows.filter((row) => !removed.includes(row));
  for (const row of removed) {
    recordRowAudit(db, table, "DELETE", row, null, ctx.userId, ctx.now);
  }
  return {
    rows: removed,
    changes: withAuditChange(table, removed.map(() => change(table, "DELETE"))),
    count: null,
  };
}

function change(
  table: TableName,
  eventType: TableChange["eventType"],
): TableChange {
  return { table, eventType };
}

function shapeData(rows: Row[], state: QueryState): unknown {
  if (state.head || !state.returnsRows) return null;
  const projected = rows.map((row) => projectRow(row, state.columns));

  if (state.single === "one") {
    if (projected.length !== 1) {
      throw new LocalDbError(
        "JSON object requested, multiple (or no) rows returned",
        "PGRST116",
      );
    }
    return projected[0];
  }
  if (state.single === "maybe") {
    if (projected.length > 1) {
      throw new LocalDbError(
        "JSON object requested, multiple (or no) rows returned",
        "PGRST116",
      );
    }
    return projected[0] ?? null;
  }
  return projected;
}

function parseColumns(columns: string | undefined): string[] | null {
  if (!columns) return null;
  const names = columns
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  return names.length === 0 || names.includes("*") ? null : names;
}

function projectRow(row: Row, columns: string[] | null): Row {
  if (columns === null) return { ...row };
  return Object.fromEntries(
    columns.map((column) => [column, row[column] ?? null]),
  );
}

// Postgres sorts NULLs last when ascending and first when descending.
function orderRows(rows: Row[], orders: OrderSpec[]): Row[] {
  if (orders.length === 0) return rows;
  return [...rows].sort((left, right) => {
    for (const { column, ascending } of orders) {
      const difference = compareForOrder(left[column], right[column]);
      if (difference !== 0) return ascending ? difference : -difference;
    }
    return 0;
  });
}

function compareForOrder(left: unknown, right: unknown): number {
  const leftMissing = left === null || left === undefined;
  const rightMissing = right === null || right === undefined;
  if (leftMissing || rightMissing)
    return leftMissing === rightMissing ? 0 : leftMissing ? 1 : -1;
  if (typeof left === "number" && typeof right === "number")
    return left - right;
  return String(left).localeCompare(String(right));
}

function compareForFilter(left: unknown, right: unknown): number {
  if (typeof left === "number" && typeof right === "number")
    return left - right;
  const a = String(left);
  const b = String(right);
  return a < b ? -1 : a > b ? 1 : 0;
}
