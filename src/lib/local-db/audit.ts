import type { LocalDatabase, Row, TableChange } from "./store";

export type AuditEntry = {
  action: string;
  tableName: string;
  recordId?: string | null;
  userId?: string | null;
  oldData?: Row | null;
  newData?: Row | null;
};

export const AUDIT_CHANGE: TableChange = { table: "audit_logs", eventType: "INSERT" };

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
