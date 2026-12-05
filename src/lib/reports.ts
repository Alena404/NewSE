import { supabase } from "@/lib/local-db/client";

export type ReportRange = { from: string; to: string };

export type ClinicReport = {
  range: ReportRange;
  patientsRegistered: number;
  consultations: number;
  consultationsByDay: { day: string; count: number }[];
  labRequests: number;
  labRequestsByTest: { testName: string; count: number }[];
  prescriptions: number;
  queueVisits: number;
  lowStock: { medicineName: string; onHand: number; reorderLevel: number }[];
};

function localDayStart(day: string): string {
  return new Date(`${day}T00:00:00`).toISOString();
}

function localDayAfter(day: string): string {
  const date = new Date(`${day}T00:00:00`);
  date.setDate(date.getDate() + 1);
  return date.toISOString();
}

function localDayOf(timestamp: string): string {
  return new Date(timestamp).toLocaleDateString("en-CA");
}

function countByKey<T>(items: T[], keyOf: (item: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = keyOf(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function throwOnError(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function loadClinicReport(range: ReportRange): Promise<ClinicReport> {
  const start = localDayStart(range.from);
  const end = localDayAfter(range.to);

  const [patients, consultations, labRequests, prescriptions, queue, medicines, batches] =
    await Promise.all([
      supabase.from("patients").select("created_at").gte("created_at", start).lt("created_at", end),
      supabase.from("consultations").select("created_at").gte("created_at", start).lt("created_at", end),
      supabase.from("laboratory_requests").select("test_name, requested_at").gte("requested_at", start).lt("requested_at", end),
      supabase.from("prescriptions").select("created_at").gte("created_at", start).lt("created_at", end),
      supabase.from("queue_entries").select("queue_date").gte("queue_date", range.from).lte("queue_date", range.to),
      supabase.from("medicines").select("id, name, reorder_level").eq("is_active", true),
      supabase.from("inventory_batches").select("medicine_id, quantity_on_hand"),
    ]);

  for (const result of [patients, consultations, labRequests, prescriptions, queue, medicines, batches]) {
    throwOnError(result.error);
  }

  const consultationsByDay = countByKey(consultations.data ?? [], (row) =>
    localDayOf(row.created_at),
  );
  const labByTest = countByKey(labRequests.data ?? [], (row) => row.test_name);

  const onHandByMedicine = new Map<string, number>();
  for (const batch of batches.data ?? []) {
    onHandByMedicine.set(
      batch.medicine_id,
      (onHandByMedicine.get(batch.medicine_id) ?? 0) + batch.quantity_on_hand,
    );
  }
  const lowStock = (medicines.data ?? [])
    .map((medicine) => ({
      medicineName: medicine.name,
      onHand: onHandByMedicine.get(medicine.id) ?? 0,
      reorderLevel: medicine.reorder_level,
    }))
    .filter((medicine) => medicine.onHand < medicine.reorderLevel)
    .sort((left, right) => left.onHand - right.onHand);

  return {
    range,
    patientsRegistered: patients.data?.length ?? 0,
    consultations: consultations.data?.length ?? 0,
    consultationsByDay: [...consultationsByDay.entries()]
      .map(([day, count]) => ({ day, count }))
      .sort((left, right) => left.day.localeCompare(right.day)),
    labRequests: labRequests.data?.length ?? 0,
    labRequestsByTest: [...labByTest.entries()]
      .map(([testName, count]) => ({ testName, count }))
      .sort((left, right) => right.count - left.count),
    prescriptions: prescriptions.data?.length ?? 0,
    queueVisits: queue.data?.length ?? 0,
    lowStock,
  };
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function reportToCsv(report: ClinicReport): string {
  const rows: (string | number)[][] = [
    ["Brightward clinic report"],
    ["From", report.range.from],
    ["To", report.range.to],
    [],
    ["Metric", "Value"],
    ["Patients registered", report.patientsRegistered],
    ["Consultations", report.consultations],
    ["Laboratory requests", report.labRequests],
    ["Prescriptions issued", report.prescriptions],
    ["Queue visits", report.queueVisits],
    [],
    ["Day", "Consultations"],
    ...report.consultationsByDay.map((item) => [item.day, item.count]),
    [],
    ["Test", "Requests"],
    ...report.labRequestsByTest.map((item) => [item.testName, item.count]),
    [],
    ["Medicine", "On hand (base units)", "Reorder level"],
    ...report.lowStock.map((item) => [item.medicineName, item.onHand, item.reorderLevel]),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}
