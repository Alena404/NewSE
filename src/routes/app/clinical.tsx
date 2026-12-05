import { createFileRoute } from "@tanstack/react-router";
import { Activity, ClipboardPlus, LoaderCircle, Stethoscope } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Database } from "@/integrations/supabase/types";

import { ClinicalLaboratorySection } from "@/components/clinical/clinical-laboratory-section";
import { ClinicalPrescriptionSection } from "@/components/clinical/clinical-prescription-section";
import { supabase } from "@/lib/local-db/client";
import { useAppAccess } from "@/routes/app";

type AppRole = Database["public"]["Enums"]["app_role"];
type QueueEntry = Database["public"]["Tables"]["queue_entries"]["Row"];
type Visit = Database["public"]["Tables"]["visits"]["Row"];
type Consultation = Database["public"]["Tables"]["consultations"]["Row"];
type VitalSigns = Database["public"]["Tables"]["vital_signs"]["Row"];
type Diagnosis = Database["public"]["Tables"]["diagnoses"]["Row"];
type PatientSummary = Pick<
  Database["public"]["Tables"]["patients"]["Row"],
  "id" | "patient_number" | "first_name" | "last_name" | "date_of_birth" | "sex" | "phone"
>;
type ClinicalQueueItem = {
  entry: QueueEntry;
  patient: PatientSummary | null;
  visit: Visit | null;
};
type ConsultationForm = Pick<
  Consultation,
  | "chief_complaint"
  | "symptoms"
  | "history_of_present_illness"
  | "medical_history"
  | "examination_findings"
  | "doctor_notes"
>;
type VitalForm = {
  temperature_c: string;
  systolic_bp: string;
  diastolic_bp: string;
  pulse_rate: string;
  respiratory_rate: string;
  oxygen_saturation: string;
  weight_kg: string;
  height_cm: string;
  notes: string;
};
type DiagnosisForm = {
  icd10_code: string;
  description: string;
  diagnosis_type: Database["public"]["Tables"]["diagnoses"]["Row"]["diagnosis_type"];
};

const emptyConsultation: ConsultationForm = {
  chief_complaint: "",
  symptoms: "",
  history_of_present_illness: "",
  medical_history: "",
  examination_findings: "",
  doctor_notes: "",
};
const emptyVitals: VitalForm = {
  temperature_c: "",
  systolic_bp: "",
  diastolic_bp: "",
  pulse_rate: "",
  respiratory_rate: "",
  oxygen_saturation: "",
  weight_kg: "",
  height_cm: "",
  notes: "",
};
const emptyDiagnosis: DiagnosisForm = {
  icd10_code: "",
  description: "",
  diagnosis_type: "primary",
};
const clinicalRoles: AppRole[] = ["super_admin", "medical_director", "doctor", "nurse"];

export const Route = createFileRoute("/app/clinical")({
  component: ClinicalPage,
});

function ClinicalPage() {
  const { roles, profile } = useAppAccess();
  const canView = roles.some((role) => clinicalRoles.includes(role));
  const canRecordVitals = roles.some((role) => ["super_admin", "doctor", "nurse"].includes(role));
  const canWriteConsultation = roles.some((role) => ["super_admin", "doctor"].includes(role));
  const [queueItems, setQueueItems] = useState<ClinicalQueueItem[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(null);
  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const [consultationForm, setConsultationForm] = useState<ConsultationForm>(emptyConsultation);
  const [vitals, setVitals] = useState<VitalSigns[]>([]);
  const [diagnoses, setDiagnoses] = useState<Diagnosis[]>([]);
  const [vitalForm, setVitalForm] = useState<VitalForm>(emptyVitals);
  const [diagnosisForm, setDiagnosisForm] = useState<DiagnosisForm>(emptyDiagnosis);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadQueue() {
    setLoadingQueue(true);
    setError(null);
    const { data: entries, error: queueError } = await supabase
      .from("queue_entries")
      .select("*")
      .eq("queue_date", clinicDate())
      .in("status", ["in_triage", "awaiting_consultation", "in_consultation"])
      .order("department")
      .order("queue_number")
      .limit(250);

    if (queueError) {
      setError(queueError.message);
      setLoadingQueue(false);
      return;
    }

    const loadedEntries = entries ?? [];
    const patientIds = [...new Set(loadedEntries.map((entry) => entry.patient_id))];
    const visitIds = [
      ...new Set(loadedEntries.flatMap((entry) => (entry.visit_id ? [entry.visit_id] : []))),
    ];
    const [patientResult, visitResult] = await Promise.all([
      patientIds.length
        ? supabase
            .from("patients")
            .select("id,patient_number,first_name,last_name,date_of_birth,sex,phone")
            .in("id", patientIds)
        : Promise.resolve({ data: [], error: null }),
      visitIds.length
        ? supabase.from("visits").select("*").in("id", visitIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const failure = patientResult.error ?? visitResult.error;
    if (failure) {
      setError(failure.message);
      setLoadingQueue(false);
      return;
    }

    const patientsById = new Map(
      (patientResult.data ?? []).map((patient) => [patient.id, patient]),
    );
    const visitsById = new Map((visitResult.data ?? []).map((visit) => [visit.id, visit]));
    const items = loadedEntries.map((entry) => ({
      entry,
      patient: patientsById.get(entry.patient_id) ?? null,
      visit: entry.visit_id ? (visitsById.get(entry.visit_id) ?? null) : null,
    }));
    setQueueItems(items);
    setSelectedQueueId((current) =>
      current && items.some((item) => item.entry.id === current)
        ? current
        : (items[0]?.entry.id ?? null),
    );
    setLoadingQueue(false);
  }

  useEffect(() => {
    if (!canView) return;
    void loadQueue();
  }, [canView]);

  useEffect(() => {
    if (!canView) return;
    const channel = supabase
      .channel("clinical-queue")
      .on("postgres_changes", { event: "*", schema: "public", table: "queue_entries" }, () => {
        void loadQueue();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [canView]);

  const selectedItem = useMemo(
    () => queueItems.find((item) => item.entry.id === selectedQueueId) ?? null,
    [queueItems, selectedQueueId],
  );

  useEffect(() => {
    const visitId = selectedItem?.visit?.id;
    if (!visitId) {
      setConsultation(null);
      setConsultationForm(emptyConsultation);
      setVitals([]);
      setDiagnoses([]);
      return;
    }

    let active = true;
    setLoadingRecord(true);
    setError(null);
    void Promise.all([
      supabase
        .from("consultations")
        .select("*")
        .eq("visit_id", visitId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("vital_signs")
        .select("*")
        .eq("visit_id", visitId)
        .order("recorded_at", { ascending: false })
        .limit(20),
    ]).then(async ([consultationResult, vitalsResult]) => {
      if (!active) return;
      const failure = consultationResult.error ?? vitalsResult.error;
      if (failure) {
        setError(failure.message);
        setLoadingRecord(false);
        return;
      }

      const loadedConsultation = consultationResult.data;
      let loadedDiagnoses: Diagnosis[] = [];
      if (loadedConsultation) {
        const diagnosisResult = await supabase
          .from("diagnoses")
          .select("*")
          .eq("consultation_id", loadedConsultation.id)
          .order("created_at", { ascending: false });
        if (!active) return;
        if (diagnosisResult.error) {
          setError(diagnosisResult.error.message);
          setLoadingRecord(false);
          return;
        }
        loadedDiagnoses = diagnosisResult.data ?? [];
      }
      setConsultation(loadedConsultation);
      setConsultationForm(
        loadedConsultation ? consultationToForm(loadedConsultation) : emptyConsultation,
      );
      setVitals(vitalsResult.data ?? []);
      setDiagnoses(loadedDiagnoses);
      setLoadingRecord(false);
    });

    return () => {
      active = false;
    };
  }, [selectedItem?.visit?.id]);

  async function saveVitals(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canRecordVitals || !selectedItem?.patient || !selectedItem.visit) return;
    const values = {
      temperature_c: numberOrNull(vitalForm.temperature_c),
      systolic_bp: numberOrNull(vitalForm.systolic_bp),
      diastolic_bp: numberOrNull(vitalForm.diastolic_bp),
      pulse_rate: numberOrNull(vitalForm.pulse_rate),
      respiratory_rate: numberOrNull(vitalForm.respiratory_rate),
      oxygen_saturation: numberOrNull(vitalForm.oxygen_saturation),
      weight_kg: numberOrNull(vitalForm.weight_kg),
      height_cm: numberOrNull(vitalForm.height_cm),
    };
    if (Object.values(values).every((value) => value === null)) {
      setError("Enter at least one vital sign before saving.");
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    const { error: saveError } = await supabase.from("vital_signs").insert({
      ...values,
      notes: vitalForm.notes.trim() || null,
      patient_id: selectedItem.patient.id,
      visit_id: selectedItem.visit.id,
      recorded_by: profile.id,
    });
    setSaving(false);
    if (saveError) {
      setError(saveError.message);
      return;
    }
    setVitalForm(emptyVitals);
    setNotice("Vital signs recorded.");
    await loadSelectedRecords(selectedItem.visit.id);
  }

  async function saveConsultation(status: "in_progress" | "completed") {
    if (!canWriteConsultation || !selectedItem?.patient || !selectedItem.visit) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    const values = {
      ...consultationForm,
      patient_id: selectedItem.patient.id,
      visit_id: selectedItem.visit.id,
      doctor_id: profile.id,
      status: consultation?.status === "completed" ? "completed" : status,
    };
    const result = consultation
      ? await supabase
          .from("consultations")
          .update(values)
          .eq("id", consultation.id)
          .select("*")
          .single()
      : await supabase.from("consultations").insert(values).select("*").single();
    setSaving(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    setConsultation(result.data);
    setConsultationForm(consultationToForm(result.data));
    setNotice(
      result.data.status === "completed" ? "Consultation completed." : "Consultation saved.",
    );
    await loadDiagnoses(result.data.id);
  }

  async function addDiagnosis(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWriteConsultation || !consultation || !selectedItem?.patient) return;
    const code = diagnosisForm.icd10_code.trim().toUpperCase();
    if (!/^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$/.test(code)) {
      setError("Enter an ICD-10 code such as J06.9.");
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    const { error: insertError } = await supabase.from("diagnoses").insert({
      consultation_id: consultation.id,
      patient_id: selectedItem.patient.id,
      icd10_code: code,
      description: diagnosisForm.description.trim(),
      diagnosis_type: diagnosisForm.diagnosis_type,
      diagnosed_by: profile.id,
    });
    setSaving(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }
    setDiagnosisForm(emptyDiagnosis);
    setNotice("Diagnosis added to the consultation.");
    await loadDiagnoses(consultation.id);
  }

  async function loadDiagnoses(consultationId: string) {
    const { data, error: loadError } = await supabase
      .from("diagnoses")
      .select("*")
      .eq("consultation_id", consultationId)
      .order("created_at", { ascending: false });
    if (loadError) setError(loadError.message);
    else setDiagnoses(data ?? []);
  }

  async function loadSelectedRecords(visitId: string) {
    const { data, error: loadError } = await supabase
      .from("vital_signs")
      .select("*")
      .eq("visit_id", visitId)
      .order("recorded_at", { ascending: false })
      .limit(20);
    if (loadError) setError(loadError.message);
    else setVitals(data ?? []);
  }

  if (!canView) {
    return (
      <div className="workspace-page">
        <p className="workspace-error" role="alert">
          Your staff role does not have access to clinical records.
        </p>
      </div>
    );
  }

  return (
    <div className="workspace-page">
      <div className="workspace-page-heading">
        <div>
          <p className="workspace-eyebrow">MODULE 04 · ELECTRONIC MEDICAL RECORDS</p>
          <h1>Clinical records</h1>
          <p>Review active visits, record observations, and document consultations.</p>
        </div>
        <span className="workspace-date">Clinic time · Africa/Douala</span>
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

      <section className="clinical-layout">
        <div className="clinical-panel clinical-queue-panel">
          <div className="clinical-panel-heading">
            <span className="clinical-panel-icon">
              <Activity size={17} />
            </span>
            <div>
              <h2>Visits in care</h2>
              <p>{queueItems.length} active today</p>
            </div>
            <button
              aria-label="Refresh active visits"
              className="clinical-refresh"
              disabled={loadingQueue}
              onClick={() => void loadQueue()}
              type="button"
            >
              {loadingQueue ? <LoaderCircle className="spin" size={16} /> : "Refresh"}
            </button>
          </div>
          {loadingQueue ? (
            <div className="clinical-empty">
              <LoaderCircle className="spin" size={20} />
              <span>Loading today&apos;s visits…</span>
            </div>
          ) : queueItems.length === 0 ? (
            <div className="clinical-empty">
              <ClipboardPlus size={22} />
              <strong>No active visits</strong>
              <span>Visits in triage or consultation will appear here.</span>
            </div>
          ) : (
            <div className="clinical-visit-list">
              {queueItems.map(({ entry, patient, visit }) => (
                <button
                  aria-pressed={selectedQueueId === entry.id}
                  className={`clinical-visit${selectedQueueId === entry.id ? " clinical-visit-active" : ""}`}
                  key={entry.id}
                  onClick={() => {
                    setSelectedQueueId(entry.id);
                    setNotice(null);
                  }}
                  type="button"
                >
                  <span className="clinical-visit-number">{entry.queue_number}</span>
                  <span className="clinical-visit-info">
                    <strong>
                      {patient
                        ? `${patient.first_name} ${patient.last_name}`
                        : "Patient unavailable"}
                    </strong>
                    <small>{patient?.patient_number ?? "Patient record unavailable"}</small>
                  </span>
                  <span className="clinical-visit-meta">
                    <span className={`clinical-priority clinical-priority-${entry.priority}`}>
                      {formatLabel(entry.priority)}
                    </span>
                    <small>{formatLabel(entry.status)}</small>
                  </span>
                  {!visit && <small className="clinical-visit-warning">No visit record</small>}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="clinical-record-column">
          {!selectedItem ? (
            <div className="clinical-panel clinical-empty clinical-record-empty">
              <Stethoscope size={25} />
              <strong>Select an active visit</strong>
              <span>
                Choose a patient from today&apos;s care list to view their clinical record.
              </span>
            </div>
          ) : !selectedItem.patient || !selectedItem.visit ? (
            <div className="clinical-panel clinical-empty clinical-record-empty">
              <strong>Visit details are unavailable</strong>
              <span>
                This queue entry is missing its patient or visit record. Review the appointment and
                queue before adding clinical data.
              </span>
            </div>
          ) : (
            <>
              <section className="clinical-panel clinical-patient-summary">
                <div className="clinical-patient-avatar">
                  {selectedItem.patient.first_name.slice(0, 1)}
                  {selectedItem.patient.last_name.slice(0, 1)}
                </div>
                <div>
                  <p className="workspace-eyebrow">
                    PATIENT · {selectedItem.patient.patient_number}
                  </p>
                  <h2>
                    {selectedItem.patient.first_name} {selectedItem.patient.last_name}
                  </h2>
                  <p>
                    {formatLabel(selectedItem.patient.sex)} ·{" "}
                    {formatAge(selectedItem.patient.date_of_birth)}
                    {selectedItem.patient.phone ? ` · ${selectedItem.patient.phone}` : ""}
                  </p>
                </div>
                <div className="clinical-visit-badge">
                  <small>Visit number</small>
                  <strong>{selectedItem.visit.visit_number}</strong>
                  <span>{formatLabel(selectedItem.visit.department)}</span>
                </div>
              </section>

              {loadingRecord ? (
                <div className="clinical-panel clinical-empty">
                  <LoaderCircle className="spin" size={20} />
                  <span>Loading patient record…</span>
                </div>
              ) : (
                <>
                  <section className="clinical-panel">
                    <div className="clinical-section-heading">
                      <div>
                        <h2>Vital signs</h2>
                        <p>Record the patient&apos;s current observations.</p>
                      </div>
                    </div>
                    {canRecordVitals ? (
                      <form className="clinical-form" onSubmit={saveVitals}>
                        <div className="clinical-vitals-grid">
                          <label>
                            Temperature (°C)
                            <input
                              max="45"
                              min="25"
                              onChange={(event) =>
                                setVitalForm({ ...vitalForm, temperature_c: event.target.value })
                              }
                              step="0.1"
                              type="number"
                              value={vitalForm.temperature_c}
                            />
                          </label>
                          <label>
                            Blood pressure (mmHg)
                            <span className="clinical-bp-inputs">
                              <input
                                aria-label="Systolic blood pressure"
                                max="300"
                                min="40"
                                onChange={(event) =>
                                  setVitalForm({ ...vitalForm, systolic_bp: event.target.value })
                                }
                                placeholder="Systolic"
                                type="number"
                                value={vitalForm.systolic_bp}
                              />
                              <input
                                aria-label="Diastolic blood pressure"
                                max="200"
                                min="20"
                                onChange={(event) =>
                                  setVitalForm({ ...vitalForm, diastolic_bp: event.target.value })
                                }
                                placeholder="Diastolic"
                                type="number"
                                value={vitalForm.diastolic_bp}
                              />
                            </span>
                          </label>
                          <label>
                            Pulse (bpm)
                            <input
                              max="250"
                              min="20"
                              onChange={(event) =>
                                setVitalForm({ ...vitalForm, pulse_rate: event.target.value })
                              }
                              type="number"
                              value={vitalForm.pulse_rate}
                            />
                          </label>
                          <label>
                            Respiratory rate (/min)
                            <input
                              max="80"
                              min="4"
                              onChange={(event) =>
                                setVitalForm({ ...vitalForm, respiratory_rate: event.target.value })
                              }
                              type="number"
                              value={vitalForm.respiratory_rate}
                            />
                          </label>
                          <label>
                            Oxygen saturation (%)
                            <input
                              max="100"
                              min="40"
                              onChange={(event) =>
                                setVitalForm({
                                  ...vitalForm,
                                  oxygen_saturation: event.target.value,
                                })
                              }
                              type="number"
                              value={vitalForm.oxygen_saturation}
                            />
                          </label>
                          <label>
                            Weight (kg)
                            <input
                              max="400"
                              min="0.3"
                              onChange={(event) =>
                                setVitalForm({ ...vitalForm, weight_kg: event.target.value })
                              }
                              step="0.01"
                              type="number"
                              value={vitalForm.weight_kg}
                            />
                          </label>
                          <label>
                            Height (cm)
                            <input
                              max="260"
                              min="20"
                              onChange={(event) =>
                                setVitalForm({ ...vitalForm, height_cm: event.target.value })
                              }
                              step="0.1"
                              type="number"
                              value={vitalForm.height_cm}
                            />
                          </label>
                          <label className="clinical-field-wide">
                            Notes
                            <input
                              onChange={(event) =>
                                setVitalForm({ ...vitalForm, notes: event.target.value })
                              }
                              value={vitalForm.notes}
                            />
                          </label>
                        </div>
                        <button
                          className="app-button app-button-primary"
                          disabled={saving}
                          type="submit"
                        >
                          {saving && <LoaderCircle className="spin" size={15} />}
                          Record vitals
                        </button>
                      </form>
                    ) : (
                      <p className="clinical-readonly-note">
                        Your role can view but not record vitals.
                      </p>
                    )}
                    <div className="clinical-history">
                      <h3>Recent observations</h3>
                      {vitals.length === 0 ? (
                        <p className="clinical-history-empty">
                          No vital signs recorded for this visit.
                        </p>
                      ) : (
                        <div className="clinical-history-list">
                          {vitals.map((item) => (
                            <article className="clinical-vital-record" key={item.id}>
                              <div>
                                <span>Temperature</span>
                                <strong>{displayVital(item.temperature_c, "°C")}</strong>
                              </div>
                              <div>
                                <span>Blood pressure</span>
                                <strong>
                                  {formatBloodPressure(item.systolic_bp, item.diastolic_bp)}
                                </strong>
                              </div>
                              <div>
                                <span>Pulse</span>
                                <strong>{displayVital(item.pulse_rate, " bpm")}</strong>
                              </div>
                              <div>
                                <span>O₂ saturation</span>
                                <strong>{displayVital(item.oxygen_saturation, "%")}</strong>
                              </div>
                              <time dateTime={item.recorded_at}>
                                {formatDateTime(item.recorded_at)}
                              </time>
                              {item.notes && <p>{item.notes}</p>}
                            </article>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>

                  <section className="clinical-panel">
                    <div className="clinical-section-heading">
                      <div>
                        <h2>Consultation</h2>
                        <p>Document the clinician&apos;s assessment and plan.</p>
                      </div>
                      {consultation && (
                        <span
                          className={`clinical-consult-status clinical-consult-${consultation.status}`}
                        >
                          {formatLabel(consultation.status)}
                        </span>
                      )}
                    </div>
                    {canWriteConsultation ? (
                      <form
                        className="clinical-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void saveConsultation("in_progress");
                        }}
                      >
                        <div className="clinical-consultation-grid">
                          <label>
                            Chief complaint
                            <input
                              onChange={(event) =>
                                setConsultationForm({
                                  ...consultationForm,
                                  chief_complaint: event.target.value,
                                })
                              }
                              value={consultationForm.chief_complaint ?? ""}
                            />
                          </label>
                          <label>
                            Symptoms
                            <input
                              onChange={(event) =>
                                setConsultationForm({
                                  ...consultationForm,
                                  symptoms: event.target.value,
                                })
                              }
                              value={consultationForm.symptoms ?? ""}
                            />
                          </label>
                          <label className="clinical-field-wide">
                            History of present illness
                            <textarea
                              onChange={(event) =>
                                setConsultationForm({
                                  ...consultationForm,
                                  history_of_present_illness: event.target.value,
                                })
                              }
                              rows={3}
                              value={consultationForm.history_of_present_illness ?? ""}
                            />
                          </label>
                          <label className="clinical-field-wide">
                            Relevant medical history
                            <textarea
                              onChange={(event) =>
                                setConsultationForm({
                                  ...consultationForm,
                                  medical_history: event.target.value,
                                })
                              }
                              rows={2}
                              value={consultationForm.medical_history ?? ""}
                            />
                          </label>
                          <label className="clinical-field-wide">
                            Examination findings
                            <textarea
                              onChange={(event) =>
                                setConsultationForm({
                                  ...consultationForm,
                                  examination_findings: event.target.value,
                                })
                              }
                              rows={3}
                              value={consultationForm.examination_findings ?? ""}
                            />
                          </label>
                          <label className="clinical-field-wide">
                            Clinical notes and plan
                            <textarea
                              onChange={(event) =>
                                setConsultationForm({
                                  ...consultationForm,
                                  doctor_notes: event.target.value,
                                })
                              }
                              rows={3}
                              value={consultationForm.doctor_notes ?? ""}
                            />
                          </label>
                        </div>
                        <div className="clinical-form-actions">
                          <button
                            className="app-button app-button-primary"
                            disabled={saving}
                            type="submit"
                          >
                            {saving && <LoaderCircle className="spin" size={15} />}
                            Save consultation
                          </button>
                          <button
                            className="app-button app-button-secondary"
                            disabled={saving}
                            onClick={(event) => {
                              const form = event.currentTarget.form;
                              if (form?.reportValidity()) {
                                void saveConsultation("completed");
                              }
                            }}
                            type="button"
                          >
                            Complete consultation
                          </button>
                        </div>
                      </form>
                    ) : consultation ? (
                      <div className="clinical-consultation-readonly">
                        <p>
                          <strong>Chief complaint:</strong>{" "}
                          {consultation.chief_complaint || "Not recorded"}
                        </p>
                        <p>
                          <strong>Symptoms:</strong> {consultation.symptoms || "Not recorded"}
                        </p>
                        <p>
                          <strong>Clinical notes:</strong>{" "}
                          {consultation.doctor_notes || "Not recorded"}
                        </p>
                      </div>
                    ) : (
                      <p className="clinical-readonly-note">
                        Your role can view but not write consultations.
                      </p>
                    )}
                  </section>

                  <section className="clinical-panel">
                    <div className="clinical-section-heading">
                      <div>
                        <h2>Diagnoses</h2>
                        <p>Link one or more coded diagnoses to this consultation.</p>
                      </div>
                    </div>
                    {!consultation ? (
                      <p className="clinical-history-empty">
                        Save a consultation before adding diagnoses.
                      </p>
                    ) : (
                      <>
                        <div className="clinical-diagnosis-list">
                          {diagnoses.map((diagnosis) => (
                            <article className="clinical-diagnosis" key={diagnosis.id}>
                              <strong>{diagnosis.icd10_code}</strong>
                              <span>{diagnosis.description}</span>
                              <small>{formatLabel(diagnosis.diagnosis_type)}</small>
                            </article>
                          ))}
                          {diagnoses.length === 0 && (
                            <p className="clinical-history-empty">No diagnoses recorded.</p>
                          )}
                        </div>
                        {canWriteConsultation && (
                          <form className="clinical-diagnosis-form" onSubmit={addDiagnosis}>
                            <label>
                              ICD-10 code
                              <input
                                maxLength={8}
                                onChange={(event) =>
                                  setDiagnosisForm({
                                    ...diagnosisForm,
                                    icd10_code: event.target.value.toUpperCase(),
                                  })
                                }
                                placeholder="e.g. J06.9"
                                required
                                value={diagnosisForm.icd10_code}
                              />
                            </label>
                            <label>
                              Diagnosis
                              <input
                                onChange={(event) =>
                                  setDiagnosisForm({
                                    ...diagnosisForm,
                                    description: event.target.value,
                                  })
                                }
                                required
                                value={diagnosisForm.description}
                              />
                            </label>
                            <label>
                              Type
                              <select
                                onChange={(event) =>
                                  setDiagnosisForm({
                                    ...diagnosisForm,
                                    diagnosis_type: event.target.value,
                                  })
                                }
                                value={diagnosisForm.diagnosis_type}
                              >
                                <option value="primary">Primary</option>
                                <option value="secondary">Secondary</option>
                                <option value="provisional">Provisional</option>
                                <option value="differential">Differential</option>
                              </select>
                            </label>
                            <button
                              className="app-button app-button-primary"
                              disabled={saving || !consultation}
                              type="submit"
                            >
                              Add diagnosis
                            </button>
                          </form>
                        )}
                      </>
                    )}
                  </section>
                  {consultation && (
                    <>
                      <ClinicalLaboratorySection
                        canRequest={canWriteConsultation}
                        consultationId={consultation.id}
                        patientId={selectedItem.patient.id}
                        visitId={selectedItem.visit.id}
                      />
                      <ClinicalPrescriptionSection
                        canPrescribe={canWriteConsultation}
                        consultationId={consultation.id}
                        patientId={selectedItem.patient.id}
                      />
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </section>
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

function consultationToForm(consultation: Consultation): ConsultationForm {
  return {
    chief_complaint: consultation.chief_complaint,
    symptoms: consultation.symptoms,
    history_of_present_illness: consultation.history_of_present_illness,
    medical_history: consultation.medical_history,
    examination_findings: consultation.examination_findings,
    doctor_notes: consultation.doctor_notes,
  };
}

function numberOrNull(value: string) {
  return value.trim() ? Number(value) : null;
}

function formatLabel(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatAge(dateOfBirth: string) {
  const today = new Date();
  const birthDate = new Date(`${dateOfBirth}T00:00:00`);
  let age = today.getFullYear() - birthDate.getFullYear();
  if (
    today.getMonth() < birthDate.getMonth() ||
    (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate())
  ) {
    age -= 1;
  }
  return `${age} years`;
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Douala",
  }).format(new Date(value));
}

function displayVital(value: number | null, unit: string) {
  return value === null ? "—" : `${value}${unit}`;
}

function formatBloodPressure(systolic: number | null, diastolic: number | null) {
  return systolic === null && diastolic === null
    ? "—"
    : `${systolic ?? "—"}/${diastolic ?? "—"} mmHg`;
}
