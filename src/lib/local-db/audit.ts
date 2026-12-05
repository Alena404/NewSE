import type { LocalDatabase, Row, TableChange, TableName } from "./store";

export type AuditEntry = {
  action: string;
  tableName: string;
  recordId?: string | null;
  userId?: string | null;
  oldData?: Row | null;
  newData?: Row | null;
};

export type RecordAction = "INSERT" | "UPDATE" | "DELETE";

export const AUDIT_CHANGE: TableChange = { table: "audit_logs", eventType: "INSERT" };

// Clinical record tables: every insert, update, and delete leaves an audit row.
const AUDITED_TABLES: ReadonlySet<TableName> = new Set<TableName>([
  "consultations",
  "diagnoses",
  "vital_signs",
  "laboratory_results",
  "prescriptions",
  "prescription_items",
]);

export function appendAuditEntry(
  db: LocalDatabase,
  entry: AuditEntry,
  now: string = new Date().toISOString(),
): void {
  const logs = (db.tables.audit_logs ??= []);
  const id = logs.reduce((highest, log) => Math.max(highest, Number(log["id"] ?? 0)), 0) + 1;
  logs.push({
    id,
    action: entry.action,
    table_name: entry.tableName,
    record_id: entry.recordId ?? null,
    user_id: entry.userId ?? null,
    old_data: entry.oldData ?? null,
    new_data: entry.newData ?? null,
    created_at: now,
  });
}

export function recordRowAudit(
  db: LocalDatabase,
  table: TableName,
  action: RecordAction,
  before: Row | null,
  after: Row | null,
  userId: string | null,
  now: string,
): void {
  if (!AUDITED_TABLES.has(table)) return;
  const recordId = (after ?? before)?.["id"];
  appendAuditEntry(
    db,
    {
      action: action.toLowerCase(),
      tableName: table,
      recordId: recordId == null ? null : String(recordId),
      userId,
      oldData: before ? { ...before } : null,
      newData: after ? { ...after } : null,
    },
    now,
  );
}

// Adds the audit_logs change to a write's change list, so storage and subscribers see the new audit rows.
export function withAuditChange(table: TableName, changes: TableChange[]): TableChange[] {
  return AUDITED_TABLES.has(table) && changes.length > 0 ? [...changes, AUDIT_CHANGE] : changes;
}
