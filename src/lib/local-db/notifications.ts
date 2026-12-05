import { supabase } from "./client";

// When a patient is called, the patient now second in line is told their turn is close.
// Alerts are queued in the notifications table. No SMS provider is connected yet, so they
// stay in the "queued" state until a provider is configured to send them.
export async function queueTurnAlerts({
  department,
  queueDate,
}: {
  department: string;
  queueDate: string;
}): Promise<{ message: string } | null> {
  const { data: waiting, error: waitingError } = await supabase
    .from("queue_entries")
    .select("id,patient_id,queue_number")
    .eq("department", department)
    .eq("queue_date", queueDate)
    .in("status", ["waiting", "in_triage"])
    .order("queue_number")
    .limit(10);
  if (waitingError) return waitingError;

  const secondInLine = waiting?.[1];
  if (!secondInLine) return null;

  const { data: existing, error: existingError } = await supabase
    .from("notifications")
    .select("id")
    .eq("related_table", "queue_entries")
    .eq("related_id", secondInLine.id)
    .eq("channel", "sms")
    .limit(1);
  if (existingError) return existingError;
  if (existing?.length) return null;

  const { data: patient, error: patientError } = await supabase
    .from("patients")
    .select("phone")
    .eq("id", secondInLine.patient_id)
    .single();
  if (patientError) return patientError;

  const hasPhone = Boolean(patient.phone);
  const { error: insertError } = await supabase.from("notifications").insert({
    channel: "sms",
    patient_id: secondInLine.patient_id,
    phone: patient.phone,
    message: `Your turn is coming up soon. You are queue number ${secondInLine.queue_number} in ${department}. Please stay close to the desk.`,
    related_table: "queue_entries",
    related_id: secondInLine.id,
    status: hasPhone ? "queued" : "no_phone",
    error: hasPhone ? null : "Patient has no phone number on file.",
  });
  return insertError;
}
