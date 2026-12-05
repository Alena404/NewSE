import type { Database } from "@/integrations/supabase/types";
import { readDatabase, LocalDbError, type LocalDatabase, type Row } from "./store";
import { runTransaction, type Transaction } from "./transaction";

type AppRole = Database["public"]["Enums"]["app_role"];

export const LAB_REQUESTER_ROLES: AppRole[] = ["super_admin", "doctor"];
export const LAB_TECHNICIAN_ROLES: AppRole[] = ["super_admin", "lab_technician"];
export const LAB_APPROVER_ROLES: AppRole[] = ["super_admin", "medical_director", "doctor"];

export const LAB_TEST_CATALOG = [
  { code: "FBC", name: "Full blood count" },
  { code: "MRDT", name: "Malaria rapid diagnostic test" },
  { code: "HGB", name: "Haemoglobin" },
  { code: "GLU", name: "Random blood glucose" },
  { code: "UDIP", name: "Urine dipstick" },
  { code: "WID", name: "Widal test" },
  { code: "STM", name: "Stool microscopy" },
] as const;

export type LabRequestStatus = "requested" | "in_progress" | "awaiting_approval" | "completed";

export type LabResultInput = {
  parameter: string;
  resultValue: string;
  unit: string | null;
  referenceRange: string | null;
  isAbnormal: boolean;
  comments: string | null;
};

export type LabResultView = {
  id: string;
  parameter: string;
  resultValue: string;
  unit: string | null;
  referenceRange: string | null;
  isAbnormal: boolean;
  comments: string | null;
  status: string;
  recordedBy: string | null;
  reviewedBy: string | null;
  approvedAt: string | null;
};

export type LabRequestView = {
  id: string;
  status: LabRequestStatus;
  priority: string;
  testName: string;
  testCode: string | null;
  clinicalNotes: string | null;
  requestedAt: string;
  patientId: string;
  patientName: string;
  patientNumber: string;
  requestedBy: string;
  assignedToId: string | null;
  assignedTo: string | null;
  results: LabResultView[];
};

export const LAB_STATUS_LABELS: Record<LabRequestStatus, string> = {
  requested: "Awaiting collection",
  in_progress: "In progress",
  awaiting_approval: "Awaiting approval",
  completed: "Completed",
};

function assertRole(tx: Transaction, roles: AppRole[], message: string): void {
  if (!tx.hasAnyRole(roles)) throw new LocalDbError(message, "42501");
}

function requireText(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new LocalDbError(`${label} is required.`, "P0001");
  return trimmed;
}

function requireRequestInStatus(tx: Transaction, requestId: string, status: string): Row {
  const request = tx.require(
    "laboratory_requests",
    (row) => row["id"] === requestId,
    "Laboratory request not found.",
  );
  if (request["status"] !== status) {
    throw new LocalDbError(
      `This request is ${LAB_STATUS_LABELS[request["status"] as LabRequestStatus] ?? String(request["status"])}, not ${LAB_STATUS_LABELS[status as LabRequestStatus]}.`,
      "P0001",
    );
  }
  return request;
}

export function createLabRequest(input: {
  patientId: string;
  visitId: string;
  consultationId: string | null;
  testCode: string;
  testName: string;
  priority: "normal" | "urgent" | "emergency";
  clinicalNotes: string | null;
}): Promise<Row> {
  return runTransaction((tx) => {
    assertRole(tx, LAB_REQUESTER_ROLES, "Only doctors can request laboratory tests.");
    const visit = tx.require("visits", (row) => row["id"] === input.visitId, "Visit not found.");
    if (visit["patient_id"] !== input.patientId) {
      throw new LocalDbError("This visit belongs to a different patient.", "P0001");
    }
    if (input.consultationId) {
      const consultation = tx.require(
        "consultations",
        (row) => row["id"] === input.consultationId,
        "Consultation not found.",
      );
      if (consultation["visit_id"] !== visit["id"]) {
        throw new LocalDbError("This consultation belongs to a different visit.", "P0001");
      }
    }

    return tx.insert("laboratory_requests", {
      patient_id: input.patientId,
      visit_id: input.visitId,
      consultation_id: input.consultationId,
      requested_by: tx.userId,
      test_code: input.testCode,
      test_name: requireText(input.testName, "Test name"),
      priority: input.priority,
      clinical_notes: input.clinicalNotes?.trim() || null,
      status: "requested",
    });
  });
}

export function assignLabRequest(requestId: string): Promise<void> {
  return runTransaction((tx) => {
    assertRole(tx, LAB_TECHNICIAN_ROLES, "Only laboratory technicians can collect samples.");
    const request = requireRequestInStatus(tx, requestId, "requested");
    tx.update("laboratory_requests", request, {
      assigned_to: tx.userId,
      status: "in_progress",
    });
  });
}

// Results take the patient from the request itself, so a result cannot be attached to another patient.
export function recordLabResult(requestId: string, input: LabResultInput): Promise<void> {
  return runTransaction((tx) => {
    assertRole(tx, LAB_TECHNICIAN_ROLES, "Only laboratory technicians can record results.");
    const request = requireRequestInStatus(tx, requestId, "in_progress");
    if (request["assigned_to"] !== tx.userId) {
      throw new LocalDbError("Only the technician assigned to this request can record results.", "42501");
    }
    tx.insert("laboratory_results", {
      request_id: requestId,
      patient_id: request["patient_id"],
      parameter: requireText(input.parameter, "Parameter"),
      result_value: requireText(input.resultValue, "Result"),
      unit: input.unit?.trim() || null,
      reference_range: input.referenceRange?.trim() || null,
      is_abnormal: input.isAbnormal,
      comments: input.comments?.trim() || null,
    });
  });
}

export function submitLabRequest(requestId: string): Promise<void> {
  return runTransaction((tx) => {
    assertRole(tx, LAB_TECHNICIAN_ROLES, "Only laboratory technicians can submit results.");
    const request = requireRequestInStatus(tx, requestId, "in_progress");
    if (request["assigned_to"] !== tx.userId) {
      throw new LocalDbError("Only the technician assigned to this request can submit it.", "42501");
    }
    const results = tx.filter("laboratory_results", (row) => row["request_id"] === requestId);
    if (results.length === 0) {
      throw new LocalDbError("Record at least one result before submitting.", "P0001");
    }
    tx.update("laboratory_requests", request, { status: "awaiting_approval" });
  });
}

// A clinician other than the technician who recorded the results must approve them.
export function approveLabRequest(requestId: string): Promise<void> {
  return runTransaction((tx) => {
    assertRole(tx, LAB_APPROVER_ROLES, "Only clinicians can approve laboratory results.");
    const request = requireRequestInStatus(tx, requestId, "awaiting_approval");
    const results = tx.filter("laboratory_results", (row) => row["request_id"] === requestId);
    if (results.some((row) => row["recorded_by"] === tx.userId)) {
      throw new LocalDbError("Results must be approved by a different clinician.", "P0001");
    }
    for (const result of results) {
      tx.update("laboratory_results", result, {
        status: "approved",
        reviewed_by: tx.userId,
        approved_at: tx.now,
      });
    }
    tx.update("laboratory_requests", request, { status: "completed" });
  });
}

export async function loadLabRequests(patientId?: string): Promise<LabRequestView[]> {
  const db: LocalDatabase = await readDatabase();
  const rows = (db.tables.laboratory_requests ?? [])
    .filter((request) => patientId === undefined || request["patient_id"] === patientId)
    .sort((left, right) => String(right["requested_at"]).localeCompare(String(left["requested_at"])));

  return rows.map((request) => {
    const patient = (db.tables.patients ?? []).find((row) => row["id"] === request["patient_id"]);
    const results = (db.tables.laboratory_results ?? [])
      .filter((result) => result["request_id"] === request["id"])
      .map<LabResultView>((result) => ({
        id: String(result["id"]),
        parameter: String(result["parameter"]),
        resultValue: String(result["result_value"]),
        unit: (result["unit"] as string | null) ?? null,
        referenceRange: (result["reference_range"] as string | null) ?? null,
        isAbnormal: result["is_abnormal"] === true,
        comments: (result["comments"] as string | null) ?? null,
        status: String(result["status"]),
        recordedBy: (result["recorded_by"] as string | null) ?? null,
        reviewedBy: (result["reviewed_by"] as string | null) ?? null,
        approvedAt: (result["approved_at"] as string | null) ?? null,
      }));

    return {
      id: String(request["id"]),
      status: request["status"] as LabRequestStatus,
      priority: String(request["priority"]),
      testName: String(request["test_name"]),
      testCode: (request["test_code"] as string | null) ?? null,
      clinicalNotes: (request["clinical_notes"] as string | null) ?? null,
      requestedAt: String(request["requested_at"]),
      patientId: String(request["patient_id"]),
      patientName: patient ? `${patient["first_name"]} ${patient["last_name"]}` : "Unknown patient",
      patientNumber: String(patient?.["patient_number"] ?? ""),
      requestedBy: profileName(db, request["requested_by"]),
      assignedToId: (request["assigned_to"] as string | null) ?? null,
      assignedTo: request["assigned_to"] ? profileName(db, request["assigned_to"]) : null,
      results,
    };
  });
}

function profileName(db: LocalDatabase, profileId: unknown): string {
  const profile = (db.tables.profiles ?? []).find((row) => row["id"] === profileId);
  return String(profile?.["full_name"] ?? "Unknown staff");
}
