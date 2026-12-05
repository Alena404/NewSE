import {
  LocalDbError,
  type LocalDatabase,
  type Row,
  type TableName,
} from "./store";

export type RuleContext = {
  db: LocalDatabase;
  userId: string | null;
  now: string;
};

const CLINIC_TIME_ZONE = "Africa/Douala";
const DEFAULT_DEPARTMENT = "general";

// Mirrors the unique constraints in the Postgres schema that the screens can violate.
const UNIQUE_KEYS: Partial<Record<TableName, string[][]>> = {
  user_roles: [["user_id", "role"]],
  patients: [["patient_number"]],
  visits: [["visit_number"], ["billing_reference"]],
  queue_entries: [["queue_date", "department", "queue_number"]],
  medicine_units: [["code"]],
  medicine_unit_conversions: [["medicine_id", "unit_id"]],
  inventory_batches: [["medicine_id", "batch_number"]],
};

export function clinicDate(date: Date = new Date()): string {
  return date.toLocaleDateString("en-CA", { timeZone: CLINIC_TIME_ZONE });
}

export function definedValues(values: Row): Row {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  );
}

export function applyInsertRules(
  table: TableName,
  input: Row,
  ctx: RuleContext,
): Row {
  const row: Row = {
    id: crypto.randomUUID(),
    ...insertDefaults(table, ctx),
    ...definedValues(input),
  };

  switch (table) {
    case "patients":
      row["phone_normalized"] = digitsOnly(row["phone"]);
      if (!row["patient_number"])
        row["patient_number"] = nextPatientNumber(ctx);
      break;
    case "visits":
      if (!row["visit_number"] || !row["billing_reference"]) {
        const numbers = nextVisitNumbers(ctx);
        row["visit_number"] ||= numbers.visitNumber;
        row["billing_reference"] ||= numbers.billingReference;
      }
      break;
    case "queue_entries":
      row["queue_number"] = nextQueueNumber(ctx.db, row);
      break;
    default:
      break;
  }

  return row;
}

export function applyUpdateRules(
  table: TableName,
  before: Row,
  after: Row,
  ctx: RuleContext,
): Row {
  const next: Row = { ...after };
  if ("updated_at" in before) next["updated_at"] = ctx.now;

  switch (table) {
    case "patients":
      if ("phone" in next) next["phone_normalized"] = digitsOnly(next["phone"]);
      break;
    case "queue_entries":
      if (next["status"] !== before["status"])
        applyQueueStatusTimestamps(next, ctx.now);
      break;
    case "profiles":
      assertProfileChangeAllowed(before, next, ctx);
      break;
    default:
      break;
  }

  return next;
}

export function assertUniqueConstraints(
  table: TableName,
  row: Row,
  db: LocalDatabase,
  replacing: Row | null,
): void {
  const rows = db.tables[table] ?? [];
  for (const columns of UNIQUE_KEYS[table] ?? []) {
    const duplicate = rows.some(
      (existing) =>
        existing !== replacing &&
        columns.every((column) => existing[column] === row[column]),
    );
    if (duplicate) {
      throw new LocalDbError(
        `duplicate key value violates unique constraint "${table}_${columns.join("_")}_key"`,
        "23505",
      );
    }
  }
}

function insertDefaults(table: TableName, ctx: RuleContext): Row {
  const { now, userId } = ctx;
  switch (table) {
    case "user_roles":
      return { created_at: now, assigned_by: null };
    case "patients":
      return {
        is_active: true,
        created_by: userId,
        created_at: now,
        updated_at: now,
      };
    case "emergency_contacts":
      return { is_primary: true, created_at: now };
    case "appointments":
      return {
        department: DEFAULT_DEPARTMENT,
        duration_minutes: 15,
        status: "scheduled",
        created_by: userId,
        created_at: now,
        updated_at: now,
      };
    case "visits":
      return {
        department: DEFAULT_DEPARTMENT,
        visit_type: "outpatient",
        status: "open",
        started_at: now,
        created_by: userId,
        created_at: now,
        updated_at: now,
      };
    case "queue_entries":
      return {
        queue_date: clinicDate(new Date(now)),
        department: DEFAULT_DEPARTMENT,
        priority: "normal",
        status: "waiting",
        checked_in_at: now,
        created_by: userId,
        updated_at: now,
      };
    case "consultations":
      return {
        status: "in_progress",
        doctor_id: userId,
        created_at: now,
        updated_at: now,
      };
    case "vital_signs":
      return { recorded_by: userId, recorded_at: now };
    case "diagnoses":
      return {
        diagnosis_type: "primary",
        diagnosed_by: userId,
        created_at: now,
      };
    case "prescriptions":
      return {
        status: "open",
        prescribed_by: userId,
        created_at: now,
        updated_at: now,
      };
    case "prescription_items":
      return { quantity_dispensed: 0 };
    case "medicines":
      return {
        is_active: true,
        requires_prescription: false,
        reorder_level: 0,
        unit_price: 0,
        created_at: now,
        updated_at: now,
      };
    case "medicine_units":
      return { created_at: now };
    case "inventory_batches":
      return {
        quantity_on_hand: 0,
        received_at: now,
        received_by: userId,
      };
    case "stock_movements":
      return { performed_by: userId, created_at: now };
    case "laboratory_requests":
      return {
        status: "requested",
        priority: "normal",
        requested_by: userId,
        requested_at: now,
        updated_at: now,
      };
    case "laboratory_results":
      return {
        status: "pending_review",
        is_abnormal: false,
        recorded_by: userId,
        created_at: now,
      };
    default:
      return {};
  }
}

function nextPatientNumber(ctx: RuleContext): string {
  ctx.db.sequences.patient_number += 1;
  return `CC-${ctx.now.slice(0, 4)}-${padSequence(ctx.db.sequences.patient_number)}`;
}

function nextVisitNumbers(ctx: RuleContext): {
  visitNumber: string;
  billingReference: string;
} {
  ctx.db.sequences.visit_number += 1;
  const sequence = padSequence(ctx.db.sequences.visit_number);
  return {
    visitNumber: `V-${ctx.now.slice(0, 10).replaceAll("-", "")}-${sequence}`,
    billingReference: `BR-${ctx.now.slice(0, 4)}-${sequence}`,
  };
}

function nextQueueNumber(db: LocalDatabase, row: Row): number {
  const sameQueue = (db.tables.queue_entries ?? []).filter(
    (entry) =>
      entry["queue_date"] === row["queue_date"] &&
      entry["department"] === row["department"],
  );
  return (
    sameQueue.reduce(
      (highest, entry) => Math.max(highest, Number(entry["queue_number"] ?? 0)),
      0,
    ) + 1
  );
}

function applyQueueStatusTimestamps(row: Row, now: string): void {
  const status = row["status"];
  if (
    (status === "in_triage" || status === "in_consultation") &&
    !row["called_at"]
  ) {
    row["called_at"] = now;
  }
  if (status === "completed" || status === "cancelled") {
    row["completed_at"] = now;
  }
}

function assertProfileChangeAllowed(
  before: Row,
  after: Row,
  ctx: RuleContext,
): void {
  if (
    after["is_active"] !== before["is_active"] &&
    !hasRole(ctx, ctx.userId, "super_admin")
  ) {
    throw new LocalDbError(
      "Only a Super Administrator can change account status",
      "P0001",
    );
  }
  if (
    after["id"] === ctx.userId &&
    before["is_active"] === true &&
    after["is_active"] === false
  ) {
    throw new LocalDbError("You cannot deactivate your own account", "P0001");
  }
}

function hasRole(
  ctx: RuleContext,
  userId: string | null,
  role: string,
): boolean {
  return (ctx.db.tables.user_roles ?? []).some(
    (assignment) =>
      assignment["user_id"] === userId && assignment["role"] === role,
  );
}

function padSequence(value: number): string {
  return String(value).padStart(6, "0");
}

function digitsOnly(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "");
}
