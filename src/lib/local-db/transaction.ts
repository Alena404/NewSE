import type { Database } from "@/integrations/supabase/types";
import { getCurrentUserId } from "./auth";
import { enqueueWrites, type OutboxDraft } from "../offline/outbox";
import { recordRowAudit, withAuditChange } from "./audit";
import {
  applyInsertRules,
  applyUpdateRules,
  assertUniqueConstraints,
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

type AppRole = Database["public"]["Enums"]["app_role"];

// Work inside a transaction is applied to a copy of the database. Nothing is written unless
// the whole unit of work completes, so a thrown error leaves every table unchanged.
export class Transaction {
  private readonly changes: TableChange[] = [];
  private readonly drafts: OutboxDraft[] = [];

  constructor(
    readonly db: LocalDatabase,
    readonly ctx: RuleContext,
  ) {}

  get userId(): string | null {
    return this.ctx.userId;
  }

  get now(): string {
    return this.ctx.now;
  }

  rows(table: TableName): Row[] {
    return (this.db.tables[table] ??= []);
  }

  find(table: TableName, predicate: (row: Row) => boolean): Row | undefined {
    return this.rows(table).find(predicate);
  }

  filter(table: TableName, predicate: (row: Row) => boolean): Row[] {
    return this.rows(table).filter(predicate);
  }

  require(table: TableName, predicate: (row: Row) => boolean, message: string): Row {
    const row = this.find(table, predicate);
    if (!row) throw new LocalDbError(message, "P0002");
    return row;
  }

  hasAnyRole(roles: AppRole[]): boolean {
    return this.filter(
      "user_roles",
      (row) => row["user_id"] === this.userId && roles.includes(row["role"] as AppRole),
    ).length > 0;
  }

  insert(table: TableName, input: Row): Row {
    const row = applyInsertRules(table, input, this.ctx);
    assertUniqueConstraints(table, row, this.db, null);
    this.rows(table).push(row);
    recordRowAudit(this.db, table, "INSERT", null, row, this.userId, this.now);
    this.changes.push(...withAuditChange(table, [{ table, eventType: "INSERT" }]));
    this.drafts.push(this.outboxDraft("INSERT", table, row));
    return row;
  }

  update(table: TableName, target: Row, values: Row): Row {
    const before = { ...target };
    const after = applyUpdateRules(table, target, { ...target, ...values }, this.ctx);
    assertUniqueConstraints(table, after, this.db, target);
    Object.assign(target, after);
    recordRowAudit(this.db, table, "UPDATE", before, target, this.userId, this.now);
    this.changes.push(...withAuditChange(table, [{ table, eventType: "UPDATE" }]));
    this.drafts.push(this.outboxDraft("UPDATE", table, target));
    return target;
  }

  commit(): void {
    if (this.changes.length > 0) saveDatabase(this.db, this.changes);
  }

  pendingWrites(): OutboxDraft[] {
    return this.drafts;
  }

  private outboxDraft(operation: OutboxDraft["operation"], table: TableName, row: Row): OutboxDraft {
    return {
      operation,
      table_name: table,
      record_id: typeof row["id"] === "string" ? row["id"] : null,
      payload: { ...row },
      user_id: this.userId,
    };
  }
}

export async function runTransaction<T>(work: (tx: Transaction) => T): Promise<T> {
  const db = await readDatabase();
  const tx = new Transaction(db, {
    db,
    userId: getCurrentUserId(),
    now: new Date().toISOString(),
  });
  const result = work(tx);
  tx.commit();
  enqueueWrites(tx.pendingWrites());
  return result;
}
