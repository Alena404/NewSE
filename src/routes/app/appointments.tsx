import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  LoaderCircle,
  Monitor,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Database } from "@/integrations/supabase/types";

import { supabase } from "@/lib/local-db/client";
import { queueTurnAlerts } from "@/lib/local-db/notifications";
import { useAppAccess } from "@/routes/app";

type Appointment = Database["public"]["Tables"]["appointments"]["Row"];
type AppointmentStatus = Database["public"]["Enums"]["appointment_status"];
type QueueEntry = Database["public"]["Tables"]["queue_entries"]["Row"];
type QueueStatus = Database["public"]["Enums"]["queue_status"];
type PatientOption = Pick<
  Database["public"]["Tables"]["patients"]["Row"],
  "id" | "patient_number" | "first_name" | "last_name"
>;
type QueuePatient = Pick<
  Database["public"]["Tables"]["patients"]["Row"],
  "id" | "patient_number" | "first_name" | "last_name" | "phone"
>;
type StaffOption = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "full_name" | "department"
>;
type AppointmentForm = {
  patient_id: string;
  doctor_id: string;
  department: string;
  scheduled_at: string;
  duration_minutes: string;
  reason: string;
};
type WalkInForm = {
  patient_id: string;
  department: string;
  priority: "normal" | "urgent" | "emergency";
};

const activeQueueStatuses: QueueStatus[] = [
  "waiting",
  "in_triage",
  "awaiting_consultation",
  "in_consultation",
];
const queueNextStatus: Partial<Record<QueueStatus, QueueStatus>> = {
  waiting: "in_triage",
  in_triage: "awaiting_consultation",
  awaiting_consultation: "in_consultation",
  in_consultation: "completed",
};

export const Route = createFileRoute("/app/appointments")({
  component: AppointmentsPage,
});

function AppointmentsPage() {
  const { roles } = useAppAccess();
  const canManage = roles.some((role) =>
    ["super_admin", "medical_director", "doctor", "nurse", "administrator"].includes(role),
  );
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [queueEntries, setQueueEntries] = useState<QueueEntry[]>([]);
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [patientLookup, setPatientLookup] = useState<Record<string, QueuePatient>>({});
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [walkInForm, setWalkInForm] = useState<WalkInForm>({
    patient_id: "",
    department: "general",
    priority: "normal",
  });
  const [form, setForm] = useState<AppointmentForm>({
    patient_id: "",
    doctor_id: "",
    department: "general",
    scheduled_at: defaultClinicDateTime(),
    duration_minutes: "15",
    reason: "",
  });

  async function loadSchedule() {
    setLoading(true);
    setError(null);
    const date = clinicDate();
    const start = new Date(`${date}T00:00:00+01:00`).toISOString();
    const end = new Date(`${shiftDate(date, 1)}T00:00:00+01:00`).toISOString();

    const [appointmentResult, queueResult, patientResult, profileResult, doctorResult] =
      await Promise.all([
        supabase
          .from("appointments")
          .select("*")
          .gte("scheduled_at", start)
          .lt("scheduled_at", end)
          .order("scheduled_at")
          .limit(250),
        supabase
          .from("queue_entries")
          .select("*")
          .eq("queue_date", date)
          .order("department")
          .order("queue_number")
          .limit(500),
        supabase
          .from("patients")
          .select("id,patient_number,first_name,last_name")
          .eq("is_active", true)
          .order("last_name")
          .limit(500),
        supabase
          .from("profiles")
          .select("id,full_name,department")
          .eq("is_active", true)
          .order("full_name")
          .limit(500),
        supabase.from("user_roles").select("user_id").eq("role", "doctor"),
      ]);

    const failure =
      appointmentResult.error ??
      queueResult.error ??
      patientResult.error ??
      profileResult.error ??
      doctorResult.error;
    if (failure) {
      setError(failure.message);
      setLoading(false);
      return;
    }

    const doctorIds = new Set((doctorResult.data ?? []).map((item) => item.user_id));
    const loadedQueue = queueResult.data ?? [];
    const patientIds = [...new Set(loadedQueue.map((entry) => entry.patient_id))];
    let queuePatients: QueuePatient[] = [];
    if (patientIds.length) {
      const { data, error: queuePatientError } = await supabase
        .from("patients")
        .select("id,patient_number,first_name,last_name,phone")
        .in("id", patientIds);
      if (queuePatientError) {
        setError(queuePatientError.message);
        setLoading(false);
        return;
      }
      queuePatients = data ?? [];
    }

    setAppointments(appointmentResult.data ?? []);
    setQueueEntries(loadedQueue);
    setPatients(patientResult.data ?? []);
    setStaff((profileResult.data ?? []).filter((profile) => doctorIds.has(profile.id)));
    setPatientLookup(Object.fromEntries(queuePatients.map((patient) => [patient.id, patient])));
    setLoading(false);
  }

  useEffect(() => {
    void loadSchedule();
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel("clinic-queue")
      .on("postgres_changes", { event: "*", schema: "public", table: "queue_entries" }, () => {
        void loadSchedule();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const visibleAppointments = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return appointments;
    return appointments.filter((appointment) => {
      const patient = patients.find((item) => item.id === appointment.patient_id);
      return [
        patient?.patient_number,
        patient?.first_name,
        patient?.last_name,
        appointment.department,
        appointment.reason,
      ].some((value) => value?.toLowerCase().includes(normalized));
    });
  }, [appointments, patients, search]);

  const activeQueue = useMemo(() => {
    return queueEntries
      .filter((entry) => activeQueueStatuses.includes(entry.status))
      .sort(
        (left, right) =>
          left.department.localeCompare(right.department) ||
          priorityOrder(left.priority) - priorityOrder(right.priority) ||
          left.queue_number - right.queue_number,
      );
  }, [queueEntries]);

  function openForm() {
    setForm({
      patient_id: "",
      doctor_id: "",
      department: "general",
      scheduled_at: defaultClinicDateTime(),
      duration_minutes: "15",
      reason: "",
    });
    setFormOpen(true);
    setError(null);
    setNotice(null);
  }

  function openWalkInForm() {
    setWalkInForm({ patient_id: "", department: "general", priority: "normal" });
    setWalkInOpen(true);
    setError(null);
    setNotice(null);
  }

  async function createAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    const { error: insertError } = await supabase.from("appointments").insert({
      patient_id: form.patient_id,
      doctor_id: form.doctor_id || null,
      department: form.department.trim().toLowerCase(),
      scheduled_at: clinicLocalToIso(form.scheduled_at),
      duration_minutes: Number(form.duration_minutes),
      reason: form.reason.trim() || null,
    });
    setSaving(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }
    setFormOpen(false);
    setNotice("Appointment scheduled.");
    await loadSchedule();
  }

  async function updateAppointmentStatus(appointment: Appointment, status: AppointmentStatus) {
    if (!canManage) return;
    setBusyId(appointment.id);
    setError(null);
    setNotice(null);
    const { error: updateError } = await supabase
      .from("appointments")
      .update({ status })
      .eq("id", appointment.id);
    setBusyId(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setNotice(`Appointment marked ${formatStatus(status)}.`);
    await loadSchedule();
  }

  async function submitWalkIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const succeeded = await createVisitAndQueue({
      patientId: walkInForm.patient_id,
      department: walkInForm.department,
      priority: walkInForm.priority,
    });
    if (succeeded) setWalkInOpen(false);
  }

  async function checkIn(appointment: Appointment) {
    return createVisitAndQueue({
      patientId: appointment.patient_id,
      department: appointment.department,
      priority: "normal",
      appointmentId: appointment.id,
    });
  }

  async function createVisitAndQueue({
    patientId,
    department,
    priority,
    appointmentId,
  }: {
    patientId: string;
    department: string;
    priority: WalkInForm["priority"];
    appointmentId?: string;
  }) {
    if (!canManage) return false;
    const operationId = appointmentId ?? `walk-in:${patientId}`;
    setBusyId(operationId);
    setError(null);
    setNotice(null);

    const { data: visit, error: visitError } = await supabase
      .from("visits")
      .insert({
        patient_id: patientId,
        appointment_id: appointmentId ?? null,
        department,
        visit_type: "outpatient",
        visit_number: "",
        billing_reference: "",
      })
      .select("id")
      .single();

    if (visitError) {
      setBusyId(null);
      setError(`Could not open the visit: ${visitError.message}`);
      return false;
    }

    const { error: queueError } = await supabase.from("queue_entries").insert({
      patient_id: patientId,
      visit_id: visit.id,
      appointment_id: appointmentId ?? null,
      department,
      priority,
    });

    if (queueError) {
      const { error: cleanupError } = await supabase
        .from("visits")
        .update({ status: "cancelled", ended_at: new Date().toISOString() })
        .eq("id", visit.id);
      setBusyId(null);
      setError(
        cleanupError
          ? `Queue check-in failed (${queueError.message}). The visit could not be rolled back (${cleanupError.message}); please contact an administrator before retrying.`
          : `Queue check-in failed and the visit was marked cancelled: ${queueError.message}`,
      );
      await loadSchedule();
      return false;
    }

    const appointmentError = appointmentId
      ? (
          await supabase
            .from("appointments")
            .update({ status: "checked_in" })
            .eq("id", appointmentId)
        ).error
      : null;

    if (appointmentError) {
      const { error: queueCleanupError } = await supabase
        .from("queue_entries")
        .update({ status: "cancelled" })
        .eq("visit_id", visit.id);
      const { error: visitCleanupError } = await supabase
        .from("visits")
        .update({ status: "cancelled", ended_at: new Date().toISOString() })
        .eq("id", visit.id);
      setBusyId(null);
      const cleanupProblems = [queueCleanupError?.message, visitCleanupError?.message].filter(
        Boolean,
      );
      setError(
        `Visit and queue were created, but the appointment status could not be updated: ${appointmentError.message}${
          cleanupProblems.length
            ? ` Rollback also reported: ${cleanupProblems.join("; ")}`
            : " The visit and queue were marked cancelled."
        }`,
      );
      await loadSchedule();
      return false;
    }

    setBusyId(null);
    setNotice(
      priority === "normal"
        ? "Patient checked in and added to today’s queue."
        : `${formatStatus(priority)} check-in added to today’s queue.`,
    );
    await loadSchedule();
    return true;
  }

  async function advanceQueue(entry: QueueEntry) {
    if (!canManage) return;
    const nextStatus = queueNextStatus[entry.status];
    if (!nextStatus) return;
    setBusyId(entry.id);
    setError(null);
    setNotice(null);
    const { error: updateError } = await supabase
      .from("queue_entries")
      .update({ status: nextStatus })
      .eq("id", entry.id);
    if (updateError) {
      setBusyId(null);
      setError(updateError.message);
      return;
    }

    if (nextStatus === "completed" && entry.visit_id) {
      const { error: visitError } = await supabase
        .from("visits")
        .update({ status: "closed", ended_at: new Date().toISOString() })
        .eq("id", entry.visit_id);
      if (visitError) {
        setBusyId(null);
        setError(`Queue completed, but the visit could not be closed: ${visitError.message}`);
        await loadSchedule();
        return;
      }
    }

    if (nextStatus === "completed" && entry.appointment_id) {
      const { error: appointmentError } = await supabase
        .from("appointments")
        .update({ status: "completed" })
        .eq("id", entry.appointment_id);
      if (appointmentError) {
        setBusyId(null);
        setError(
          `Queue completed, but the appointment could not be marked complete: ${appointmentError.message}`,
        );
        await loadSchedule();
        return;
      }
    }

    if (nextStatus === "in_consultation") {
      const alertError = await queueTurnAlerts({
        department: entry.department,
        queueDate: entry.queue_date,
      });
      if (alertError) {
        setError(
          `Patient called, but the turn alert could not be queued: ${alertError.message}`,
        );
      }
    }

    setBusyId(null);
    setNotice(`Queue ${entry.queue_number} moved to ${formatStatus(nextStatus)}.`);
    await loadSchedule();
  }

  async function cancelQueueEntry(entry: QueueEntry) {
    if (!canManage) return;
    setBusyId(entry.id);
    setError(null);
    const { error: updateError } = await supabase
      .from("queue_entries")
      .update({ status: "cancelled" })
      .eq("id", entry.id);
    setBusyId(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    const propagationErrors: string[] = [];
    if (entry.visit_id) {
      const { error: visitError } = await supabase
        .from("visits")
        .update({ status: "cancelled", ended_at: new Date().toISOString() })
        .eq("id", entry.visit_id);
      if (visitError) propagationErrors.push(`visit: ${visitError.message}`);
    }
    if (entry.appointment_id) {
      const { error: appointmentError } = await supabase
        .from("appointments")
        .update({ status: "cancelled" })
        .eq("id", entry.appointment_id);
      if (appointmentError) propagationErrors.push(`appointment: ${appointmentError.message}`);
    }
    setNotice(`Queue ${entry.queue_number} cancelled.`);
    if (propagationErrors.length) {
      setError(
        `Queue cancelled, but linked records could not all be updated: ${propagationErrors.join("; ")}`,
      );
    }
    await loadSchedule();
  }

  const servingEntries = activeQueue.filter((entry) => entry.status === "in_consultation");
  const upcomingEntries = activeQueue
    .filter((entry) => entry.status !== "in_consultation")
    .slice(0, 6);

  return (
    <div className="workspace-page">
      <div className="workspace-page-heading">
        <div>
          <p className="workspace-eyebrow">MODULE 03 · DAILY OPERATIONS</p>
          <h1>Appointments &amp; queue</h1>
          <p>Coordinate today&apos;s schedule and keep each visit moving.</p>
        </div>
        {canManage && (
          <button className="app-button app-button-primary" onClick={openForm} type="button">
            <Plus size={16} /> Schedule appointment
          </button>
        )}
      </div>

      {error && (
        <p className="workspace-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="workspace-success" role="status">
          {notice}
        </p>
      )}

      {boardOpen && (
        <section
          aria-labelledby="reception-board-title"
          aria-live="polite"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col gap-8 overflow-y-auto bg-background p-6 text-foreground md:p-10"
          role="dialog"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-4xl font-semibold" id="reception-board-title">
              Now serving
            </h2>
            <button
              aria-label="Close reception board"
              className="patient-close"
              onClick={() => setBoardOpen(false)}
              type="button"
            >
              <X size={24} />
            </button>
          </div>
          {servingEntries.length === 0 ? (
            <p className="text-xl text-muted-foreground">No patients are being seen right now.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {servingEntries.map((entry) => (
                <li
                  className="flex flex-col items-center rounded-lg border border-border bg-card p-6 text-center"
                  key={entry.id}
                >
                  <span className="text-sm uppercase tracking-wide text-muted-foreground">
                    {entry.department}
                  </span>
                  <strong className="text-7xl font-semibold tabular-nums">
                    {String(entry.queue_number).padStart(2, "0")}
                  </strong>
                </li>
              ))}
            </ul>
          )}
          <h3 className="text-2xl font-semibold">Next</h3>
          {upcomingEntries.length === 0 ? (
            <p className="text-xl text-muted-foreground">The waiting line is empty.</p>
          ) : (
            <ul className="grid grid-cols-3 gap-3 md:grid-cols-6">
              {upcomingEntries.map((entry) => (
                <li
                  className="flex flex-col items-center rounded-lg border border-border p-4 text-center"
                  key={entry.id}
                >
                  <span className="text-xs uppercase tracking-wide text-muted-foreground">
                    {entry.department}
                  </span>
                  <strong className="text-4xl font-semibold tabular-nums">
                    {String(entry.queue_number).padStart(2, "0")}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="appointment-overview">
        <div className="appointment-overview-date">
          <span className="appointment-date-icon">
            <CalendarDays size={18} />
          </span>
          <span>
            <strong>{formatClinicDate(clinicDate())}</strong>
            <small>Clinic time · Africa/Douala</small>
          </span>
        </div>
        <div className="appointment-overview-stat">
          <strong>{appointments.length}</strong>
          <span>appointments</span>
        </div>
        <div className="appointment-overview-stat">
          <strong>{activeQueue.length}</strong>
          <span>active in queue</span>
        </div>
      </section>

      <section className="queue-panel">
        <div className="queue-panel-heading">
          <div>
            <p className="workspace-eyebrow">LIVE QUEUE</p>
            <h2>Today&apos;s patient flow</h2>
          </div>
          <div className="queue-heading-actions">
            <span className="queue-live-label">
              <span /> Updates live
            </span>
            <button
              className="app-button app-button-muted"
              onClick={() => setBoardOpen(true)}
              type="button"
            >
              <Monitor size={15} /> Reception board
            </button>
            {canManage && (
              <button
                className="app-button app-button-primary"
                onClick={openWalkInForm}
                type="button"
              >
                <Plus size={15} /> Check in walk-in
              </button>
            )}
          </div>
        </div>
        {loading ? (
          <div className="patient-empty">
            <LoaderCircle className="auth-spinner" size={20} /> Loading today&apos;s queue…
          </div>
        ) : activeQueue.length === 0 ? (
          <div className="patient-empty">
            <span className="patient-empty-icon">
              <Users size={20} />
            </span>
            <strong>No active queue entries.</strong>
            <span>Check in an appointment or a walk-in patient to start today&apos;s queue.</span>
          </div>
        ) : (
          <div className="queue-list">
            {activeQueue.map((entry) => {
              const patient = patientLookup[entry.patient_id];
              return (
                <article className="queue-row" key={entry.id}>
                  <span
                    className={`queue-number${entry.priority !== "normal" ? " queue-number-priority" : ""}`}
                  >
                    {String(entry.queue_number).padStart(2, "0")}
                  </span>
                  <div className="queue-patient">
                    <strong>
                      {patient ? `${patient.last_name}, ${patient.first_name}` : "Patient record"}
                    </strong>
                    <small>
                      {patient?.patient_number ?? "Patient"} · {entry.department}
                    </small>
                  </div>
                  <span className={`queue-status queue-status-${entry.status}`}>
                    {formatStatus(entry.status)}
                  </span>
                  <span className="queue-checkin-time">
                    <Clock3 size={13} /> {formatTime(entry.checked_in_at)}
                  </span>
                  {canManage && (
                    <div className="queue-actions">
                      {queueNextStatus[entry.status] && (
                        <button
                          className="queue-next-button"
                          disabled={busyId === entry.id}
                          onClick={() => advanceQueue(entry)}
                          type="button"
                        >
                          {busyId === entry.id ? (
                            <LoaderCircle className="auth-spinner" size={14} />
                          ) : entry.status === "in_consultation" ? (
                            <Check size={14} />
                          ) : (
                            <ArrowRight size={14} />
                          )}
                          {entry.status === "in_consultation" ? "Complete" : "Next step"}
                        </button>
                      )}
                      <button
                        aria-label={`Cancel queue number ${entry.queue_number}`}
                        className="queue-cancel-button"
                        disabled={busyId === entry.id}
                        onClick={() => cancelQueueEntry(entry)}
                        type="button"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="appointment-panel">
        <div className="appointment-panel-heading">
          <div>
            <h2>Appointments today</h2>
            <p>Scheduled visits for the clinic day.</p>
          </div>
          <label className="appointment-search">
            <Search size={15} />
            <input
              aria-label="Search appointments"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search patient or department…"
              value={search}
            />
          </label>
        </div>
        {loading ? (
          <div className="patient-empty">
            <LoaderCircle className="auth-spinner" size={20} /> Loading appointments…
          </div>
        ) : visibleAppointments.length === 0 ? (
          <div className="patient-empty">
            <span className="patient-empty-icon">
              <CalendarDays size={20} />
            </span>
            <strong>No appointments found.</strong>
            <span>Schedule a visit or choose another search.</span>
          </div>
        ) : (
          <div className="patient-table-scroll">
            <table className="patient-table appointment-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Time</th>
                  <th>Department</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleAppointments.map((appointment) => {
                  const patient = patients.find((item) => item.id === appointment.patient_id);
                  return (
                    <tr key={appointment.id}>
                      <td>
                        <span className="appointment-patient-name">
                          <strong>
                            {patient
                              ? `${patient.first_name} ${patient.last_name}`
                              : "Patient record"}
                          </strong>
                          <small>{patient?.patient_number ?? "Patient"}</small>
                        </span>
                      </td>
                      <td>{formatTime(appointment.scheduled_at)}</td>
                      <td className="capitalize">{appointment.department}</td>
                      <td>{appointment.reason || "—"}</td>
                      <td>
                        <span
                          className={`appointment-status appointment-status-${appointment.status}`}
                        >
                          {formatStatus(appointment.status)}
                        </span>
                      </td>
                      <td>
                        {canManage && appointment.status === "scheduled" ? (
                          <div className="appointment-actions">
                            <button
                              className="appointment-checkin-button"
                              disabled={busyId === appointment.id}
                              onClick={() => void checkIn(appointment)}
                              type="button"
                            >
                              {busyId === appointment.id ? (
                                <LoaderCircle className="auth-spinner" size={13} />
                              ) : (
                                <Check size={13} />
                              )}{" "}
                              Check in
                            </button>
                            <button
                              className="appointment-cancel-button"
                              disabled={busyId === appointment.id}
                              onClick={() => updateAppointmentStatus(appointment, "cancelled")}
                              type="button"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span className="appointment-no-action">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {walkInOpen && (
        <div
          className="patient-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busyId) setWalkInOpen(false);
          }}
        >
          <section
            aria-labelledby="walk-in-title"
            aria-modal="true"
            className="patient-dialog appointment-dialog"
            role="dialog"
          >
            <div className="patient-dialog-heading">
              <div>
                <p className="workspace-eyebrow">WALK-IN VISIT</p>
                <h2 id="walk-in-title">Check in a patient</h2>
              </div>
              <button
                aria-label="Close walk-in check-in"
                className="patient-close"
                onClick={() => setWalkInOpen(false)}
                type="button"
              >
                <X size={19} />
              </button>
            </div>
            <form className="patient-form" onSubmit={submitWalkIn}>
              <div className="patient-form-grid">
                <label className="patient-form-wide">
                  Patient
                  <select
                    onChange={(event) =>
                      setWalkInForm({ ...walkInForm, patient_id: event.target.value })
                    }
                    required
                    value={walkInForm.patient_id}
                  >
                    <option value="">Choose a patient</option>
                    {patients.map((patient) => (
                      <option key={patient.id} value={patient.id}>
                        {patient.patient_number} · {patient.first_name} {patient.last_name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Department
                  <input
                    maxLength={100}
                    onChange={(event) =>
                      setWalkInForm({ ...walkInForm, department: event.target.value })
                    }
                    required
                    value={walkInForm.department}
                  />
                </label>
                <label>
                  Priority
                  <select
                    onChange={(event) => {
                      const priority: WalkInForm["priority"] =
                        event.target.value === "urgent" || event.target.value === "emergency"
                          ? event.target.value
                          : "normal";
                      setWalkInForm({
                        ...walkInForm,
                        priority,
                      });
                    }}
                    value={walkInForm.priority}
                  >
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                    <option value="emergency">Emergency</option>
                  </select>
                </label>
              </div>
              <div className="patient-form-actions">
                <button
                  className="app-button app-button-muted"
                  onClick={() => setWalkInOpen(false)}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="app-button app-button-primary"
                  disabled={Boolean(busyId)}
                  type="submit"
                >
                  {busyId ? (
                    <LoaderCircle className="auth-spinner" size={15} />
                  ) : (
                    <Check size={15} />
                  )}
                  {busyId ? "Checking in…" : "Check in patient"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {formOpen && (
        <div
          className="patient-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setFormOpen(false);
          }}
        >
          <section
            aria-labelledby="appointment-form-title"
            aria-modal="true"
            className="patient-dialog appointment-dialog"
            role="dialog"
          >
            <div className="patient-dialog-heading">
              <div>
                <p className="workspace-eyebrow">NEW APPOINTMENT</p>
                <h2 id="appointment-form-title">Schedule a visit</h2>
              </div>
              <button
                aria-label="Close appointment form"
                className="patient-close"
                onClick={() => setFormOpen(false)}
                type="button"
              >
                <X size={19} />
              </button>
            </div>
            {patients.length === 0 ? (
              <div className="appointment-no-patients">
                <p>Register a patient before scheduling an appointment.</p>
                <a href="/app/patients">
                  Open patient records <ArrowRight size={14} />
                </a>
              </div>
            ) : (
              <form className="patient-form" onSubmit={createAppointment}>
                <div className="patient-form-grid">
                  <label className="patient-form-wide">
                    Patient
                    <select
                      onChange={(e) => setForm({ ...form, patient_id: e.target.value })}
                      required
                      value={form.patient_id}
                    >
                      <option value="">Choose a patient</option>
                      {patients.map((patient) => (
                        <option key={patient.id} value={patient.id}>
                          {patient.patient_number} · {patient.first_name} {patient.last_name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Department
                    <input
                      maxLength={100}
                      onChange={(e) => setForm({ ...form, department: e.target.value })}
                      required
                      value={form.department}
                    />
                  </label>
                  <label>
                    Clinician <span>Optional</span>
                    <select
                      onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
                      value={form.doctor_id}
                    >
                      <option value="">Unassigned</option>
                      {staff.map((doctor) => (
                        <option key={doctor.id} value={doctor.id}>
                          {doctor.full_name}
                          {doctor.department ? ` · ${doctor.department}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="patient-form-wide">
                    Date and time (clinic local time)
                    <input
                      min={defaultClinicDateTime()}
                      onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })}
                      required
                      type="datetime-local"
                      value={form.scheduled_at}
                    />
                  </label>
                  <label>
                    Duration
                    <select
                      onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })}
                      value={form.duration_minutes}
                    >
                      {[15, 20, 30, 45, 60, 90, 120].map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {minutes} minutes
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Reason <span>Optional</span>
                    <input
                      maxLength={250}
                      onChange={(e) => setForm({ ...form, reason: e.target.value })}
                      value={form.reason}
                    />
                  </label>
                </div>
                <div className="patient-form-actions">
                  <button
                    className="app-button app-button-muted"
                    onClick={() => setFormOpen(false)}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button className="app-button app-button-primary" disabled={saving} type="submit">
                    {saving ? (
                      <LoaderCircle className="auth-spinner" size={15} />
                    ) : (
                      <CalendarDays size={15} />
                    )}
                    {saving ? "Saving…" : "Schedule appointment"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function clinicDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Douala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values["year"]}-${values["month"]}-${values["day"]}`;
}

function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00+01:00`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function defaultClinicDateTime() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Douala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values["year"]}-${values["month"]}-${values["day"]}T${values["hour"]}:${values["minute"]}`;
}

function clinicLocalToIso(value: string) {
  return new Date(`${value}:00+01:00`).toISOString();
}

function formatClinicDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Douala",
  }).format(new Date(value));
}

function formatStatus(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function priorityOrder(value: string) {
  if (value === "emergency") return 0;
  if (value === "urgent") return 1;
  return 2;
}
