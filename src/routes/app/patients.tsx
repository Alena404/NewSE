import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  Archive,
  CalendarDays,
  LoaderCircle,
  Plus,
  Search,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Database } from "@/integrations/supabase/types";

import { PatientCardButton } from "@/components/patients/patient-card-button";
import { supabase } from "@/lib/local-db/client";
import { useAppAccess } from "@/routes/app";

type Patient = Database["public"]["Tables"]["patients"]["Row"];
type PatientListRow = Pick<
  Patient,
  | "id"
  | "patient_number"
  | "first_name"
  | "last_name"
  | "other_names"
  | "date_of_birth"
  | "sex"
  | "phone"
  | "email"
  | "city"
  | "is_active"
  | "created_at"
>;
type EmergencyContact = Database["public"]["Tables"]["emergency_contacts"]["Row"];
type PatientForm = {
  first_name: string;
  last_name: string;
  other_names: string;
  date_of_birth: string;
  sex: "female" | "male";
  phone: string;
  email: string;
  address: string;
  city: string;
  national_id: string;
  blood_group: string;
  insurance_provider: string;
  insurance_number: string;
};

const emptyForm: PatientForm = {
  first_name: "",
  last_name: "",
  other_names: "",
  date_of_birth: "",
  sex: "female",
  phone: "",
  email: "",
  address: "",
  city: "",
  national_id: "",
  blood_group: "",
  insurance_provider: "",
  insurance_number: "",
};

const patientColumns =
  "id,patient_number,first_name,last_name,other_names,date_of_birth,sex,phone,email,city,is_active,created_at" as const;

export const Route = createFileRoute("/app/patients")({
  component: PatientsPage,
});

function PatientsPage() {
  const { roles } = useAppAccess();
  const canWrite = roles.some((role) =>
    ["super_admin", "medical_director", "doctor", "nurse", "administrator"].includes(role),
  );
  const [patients, setPatients] = useState<PatientListRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [form, setForm] = useState<PatientForm>(emptyForm);
  const [duplicateMatches, setDuplicateMatches] = useState<
    Database["public"]["Functions"]["find_potential_duplicates"]["Returns"]
  >([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [contactForm, setContactForm] = useState({ full_name: "", relationship: "", phone: "" });
  const [savingContact, setSavingContact] = useState(false);

  async function loadPatients() {
    setLoading(true);
    setError(null);
    const { data, error: loadError } = await supabase
      .from("patients")
      .select(patientColumns)
      .order("created_at", { ascending: false })
      .limit(250);
    if (loadError) {
      setError(loadError.message);
    } else {
      setPatients(data ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadPatients();
  }, []);

  useEffect(() => {
    if (!selectedPatient) {
      setContacts([]);
      return;
    }
    let active = true;
    void supabase
      .from("emergency_contacts")
      .select("*")
      .eq("patient_id", selectedPatient.id)
      .order("created_at", { ascending: true })
      .then(({ data, error: contactsError }) => {
        if (!active) return;
        if (contactsError) setError(contactsError.message);
        else setContacts(data ?? []);
      });
    return () => {
      active = false;
    };
  }, [selectedPatient]);

  const visiblePatients = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return patients;
    return patients.filter((patient) =>
      [
        patient.patient_number,
        patient.first_name,
        patient.last_name,
        patient.other_names,
        patient.phone,
        patient.email,
        patient.city,
      ].some((value) => value?.toLowerCase().includes(normalized)),
    );
  }, [patients, search]);

  function beginCreate() {
    setEditing(null);
    setForm(emptyForm);
    setDuplicateMatches([]);
    setFormOpen(true);
    setError(null);
    setNotice(null);
  }

  async function beginEdit(patientId: string) {
    setError(null);
    const { data: patient, error: detailError } = await supabase
      .from("patients")
      .select("*")
      .eq("id", patientId)
      .single();
    if (detailError) {
      setError(detailError.message);
      return;
    }
    setEditing(patient);
    setForm({
      first_name: patient.first_name,
      last_name: patient.last_name,
      other_names: patient.other_names ?? "",
      date_of_birth: patient.date_of_birth,
      sex: patient.sex === "male" ? "male" : "female",
      phone: patient.phone ?? "",
      email: patient.email ?? "",
      address: patient.address ?? "",
      city: patient.city ?? "",
      national_id: patient.national_id ?? "",
      blood_group: patient.blood_group ?? "",
      insurance_provider: patient.insurance_provider ?? "",
      insurance_number: patient.insurance_number ?? "",
    });
    setDuplicateMatches([]);
    setFormOpen(true);
    setError(null);
    setNotice(null);
  }

  async function showPatient(patientId: string) {
    setError(null);
    const { data, error: detailError } = await supabase
      .from("patients")
      .select("*")
      .eq("id", patientId)
      .single();
    if (detailError) {
      setError(detailError.message);
      return;
    }
    setSelectedPatient(data);
  }

  async function handlePatientSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite) return;
    setSaving(true);
    setError(null);
    setNotice(null);

    if (!editing && !duplicateMatches.length) {
      const { data, error: duplicateError } = await supabase.rpc("find_potential_duplicates", {
        _first_name: form.first_name,
        _last_name: form.last_name,
        _dob: form.date_of_birth,
        _phone: form.phone,
      });
      if (duplicateError) {
        setError(`Could not check for existing patient records: ${duplicateError.message}`);
        setSaving(false);
        return;
      }
      if (data?.length) {
        setDuplicateMatches(data);
        setSaving(false);
        return;
      }
    }

    const values = {
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      other_names: form.other_names.trim() || null,
      date_of_birth: form.date_of_birth,
      sex: form.sex,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      city: form.city.trim() || null,
      national_id: form.national_id.trim() || null,
      blood_group: form.blood_group || null,
      insurance_provider: form.insurance_provider.trim() || null,
      insurance_number: form.insurance_number.trim() || null,
    };

    const result = editing
      ? await supabase.from("patients").update(values).eq("id", editing.id)
      : await supabase.from("patients").insert({ ...values, patient_number: "" });
    setSaving(false);

    if (result.error) {
      setError(result.error.message);
      return;
    }

    setNotice(editing ? "Patient details updated." : "Patient registered successfully.");
    setFormOpen(false);
    setDuplicateMatches([]);
    await loadPatients();
  }

  async function toggleActive(patient: Pick<Patient, "id" | "is_active" | "patient_number">) {
    if (!canWrite) return;
    setError(null);
    const { error: updateError } = await supabase
      .from("patients")
      .update({ is_active: !patient.is_active })
      .eq("id", patient.id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setNotice(`${patient.patient_number} has been ${patient.is_active ? "archived" : "restored"}.`);
    await loadPatients();
  }

  async function addEmergencyContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPatient || !canWrite) return;
    setSavingContact(true);
    setError(null);
    const { data, error: contactError } = await supabase
      .from("emergency_contacts")
      .insert({
        patient_id: selectedPatient.id,
        full_name: contactForm.full_name.trim(),
        relationship: contactForm.relationship.trim() || null,
        phone: contactForm.phone.trim(),
        is_primary: contacts.length === 0,
      })
      .select("*")
      .single();
    setSavingContact(false);
    if (contactError) {
      setError(contactError.message);
      return;
    }
    setContacts((current) => [...current, data]);
    setContactForm({ full_name: "", relationship: "", phone: "" });
    setNotice("Emergency contact added.");
  }

  return (
    <div className="workspace-page">
      <div className="workspace-page-heading">
        <div>
          <p className="workspace-eyebrow">MODULE 02 · PATIENT CARE</p>
          <h1>Patient records</h1>
          <p>Find a patient, review their details, or register a new patient.</p>
        </div>
        {canWrite && (
          <button className="app-button app-button-primary" onClick={beginCreate} type="button">
            <Plus size={16} /> Register patient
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

      <section className="patient-panel">
        <div className="patient-toolbar">
          <div className="patient-search">
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Search patients"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, patient number, phone…"
              value={search}
            />
          </div>
          <span className="patient-results-count">
            {visiblePatients.length} {visiblePatients.length === 1 ? "record" : "records"}
            {patients.length === 250 ? " · latest 250" : ""}
          </span>
        </div>

        {loading ? (
          <div className="patient-empty">
            <LoaderCircle className="auth-spinner" size={20} /> Loading patient records…
          </div>
        ) : visiblePatients.length === 0 ? (
          <div className="patient-empty">
            <span className="patient-empty-icon">
              <UserRound size={20} />
            </span>
            <strong>
              {patients.length ? "No patients match that search." : "No patient records yet."}
            </strong>
            <span>
              {patients.length
                ? "Try a different name, patient number, or phone."
                : "New patient records will appear here after registration."}
            </span>
          </div>
        ) : (
          <div className="patient-table-scroll">
            <table className="patient-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Patient number</th>
                  <th>Date of birth</th>
                  <th>Phone</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visiblePatients.map((patient) => (
                  <tr key={patient.id}>
                    <td>
                      <button
                        className="patient-name-button"
                        onClick={() => showPatient(patient.id)}
                        type="button"
                      >
                        <span className="patient-avatar">
                          {patient.first_name.slice(0, 1).toUpperCase()}
                        </span>
                        <span>
                          <strong>
                            {patient.last_name}, {patient.first_name}
                          </strong>
                          <small>{patient.other_names || patient.email || "Patient record"}</small>
                        </span>
                      </button>
                    </td>
                    <td>
                      <span className="patient-number">{patient.patient_number}</span>
                    </td>
                    <td>{formatDate(patient.date_of_birth)}</td>
                    <td>{patient.phone || "—"}</td>
                    <td>
                      <span
                        className={`patient-status${patient.is_active ? " patient-status-active" : " patient-status-inactive"}`}
                      >
                        <span />
                        {patient.is_active ? "Active" : "Archived"}
                      </span>
                    </td>
                    <td>
                      <div className="patient-actions">
                        <button onClick={() => showPatient(patient.id)} type="button">
                          View
                        </button>
                        {canWrite && (
                          <>
                            <button onClick={() => beginEdit(patient.id)} type="button">
                              Edit
                            </button>
                            <button
                              aria-label={`${patient.is_active ? "Archive" : "Restore"} ${patient.patient_number}`}
                              onClick={() => toggleActive(patient)}
                              title={patient.is_active ? "Archive patient" : "Restore patient"}
                              type="button"
                            >
                              <Archive size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {formOpen && (
        <div
          className="patient-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setFormOpen(false);
          }}
        >
          <section
            aria-labelledby="patient-form-title"
            aria-modal="true"
            className="patient-dialog"
            role="dialog"
          >
            <div className="patient-dialog-heading">
              <div>
                <p className="workspace-eyebrow">
                  {editing ? "UPDATE PATIENT RECORD" : "NEW PATIENT RECORD"}
                </p>
                <h2 id="patient-form-title">
                  {editing ? "Edit patient details" : "Register a patient"}
                </h2>
              </div>
              <button
                aria-label="Close form"
                className="patient-close"
                onClick={() => setFormOpen(false)}
                type="button"
              >
                <X size={19} />
              </button>
            </div>

            {duplicateMatches.length > 0 && (
              <div className="patient-duplicate-warning" role="alert">
                <div>
                  <AlertTriangle size={18} />
                  <strong>Possible existing records</strong>
                </div>
                <p>Check these matches before creating another patient record.</p>
                <ul>
                  {duplicateMatches.map((match) => (
                    <li key={match.id}>
                      {match.first_name} {match.last_name} · {match.patient_number} ·{" "}
                      {formatDate(match.date_of_birth)} · {match.reason}
                    </li>
                  ))}
                </ul>
                <button
                  disabled={saving}
                  onClick={() => {
                    const formElement = document.getElementById("patient-registration-form");
                    if (formElement instanceof HTMLFormElement) void formElement.requestSubmit();
                  }}
                  type="button"
                >
                  {saving ? "Saving…" : "Continue with new record"}
                </button>
              </div>
            )}

            <form
              className="patient-form"
              id="patient-registration-form"
              onSubmit={handlePatientSubmit}
            >
              <div className="patient-form-grid">
                <label>
                  First name
                  <input
                    autoComplete="given-name"
                    maxLength={100}
                    onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                    required
                    value={form.first_name}
                  />
                </label>
                <label>
                  Last name
                  <input
                    autoComplete="family-name"
                    maxLength={100}
                    onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                    required
                    value={form.last_name}
                  />
                </label>
                <label>
                  Other names <span>Optional</span>
                  <input
                    maxLength={150}
                    onChange={(e) => setForm({ ...form, other_names: e.target.value })}
                    value={form.other_names}
                  />
                </label>
                <label>
                  Date of birth
                  <input
                    max={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                    required
                    type="date"
                    value={form.date_of_birth}
                  />
                </label>
                <label>
                  Sex at registration
                  <select
                    onChange={(e) =>
                      setForm({ ...form, sex: e.target.value === "male" ? "male" : "female" })
                    }
                    value={form.sex}
                  >
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                  </select>
                </label>
                <label>
                  Phone <span>Optional</span>
                  <input
                    autoComplete="tel"
                    maxLength={40}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    type="tel"
                    value={form.phone}
                  />
                </label>
                <label>
                  Email <span>Optional</span>
                  <input
                    autoComplete="email"
                    maxLength={254}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    type="email"
                    value={form.email}
                  />
                </label>
                <label>
                  City <span>Optional</span>
                  <input
                    maxLength={100}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    value={form.city}
                  />
                </label>
                <label className="patient-form-wide">
                  Address <span>Optional</span>
                  <input
                    autoComplete="street-address"
                    maxLength={250}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    value={form.address}
                  />
                </label>
                <label>
                  National ID <span>Optional</span>
                  <input
                    maxLength={80}
                    onChange={(e) => setForm({ ...form, national_id: e.target.value })}
                    value={form.national_id}
                  />
                </label>
                <label>
                  Blood group <span>Optional</span>
                  <select
                    onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                    value={form.blood_group}
                  >
                    <option value="">Not recorded</option>
                    {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((group) => (
                      <option key={group} value={group}>
                        {group}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Insurance provider <span>Optional</span>
                  <input
                    maxLength={120}
                    onChange={(e) => setForm({ ...form, insurance_provider: e.target.value })}
                    value={form.insurance_provider}
                  />
                </label>
                <label>
                  Insurance number <span>Optional</span>
                  <input
                    maxLength={100}
                    onChange={(e) => setForm({ ...form, insurance_number: e.target.value })}
                    value={form.insurance_number}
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
                    <LoaderCircle className="auth-spinner" size={16} />
                  ) : (
                    <UserRound size={15} />
                  )}
                  {saving ? "Saving…" : editing ? "Save changes" : "Register patient"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {selectedPatient && (
        <div
          className="patient-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedPatient(null);
          }}
        >
          <section
            aria-labelledby="patient-detail-title"
            aria-modal="true"
            className="patient-dialog patient-detail-dialog"
            role="dialog"
          >
            <div className="patient-dialog-heading">
              <div>
                <p className="workspace-eyebrow">{selectedPatient.patient_number}</p>
                <h2 id="patient-detail-title">
                  {selectedPatient.first_name} {selectedPatient.last_name}
                </h2>
              </div>
              <PatientCardButton onError={setError} patient={selectedPatient} />
              <button
                aria-label="Close patient details"
                className="patient-close"
                onClick={() => setSelectedPatient(null)}
                type="button"
              >
                <X size={19} />
              </button>
            </div>
            <div className="patient-detail-grid">
              <span>
                <small>Date of birth</small>
                <strong>
                  <CalendarDays size={14} /> {formatDate(selectedPatient.date_of_birth)}
                </strong>
              </span>
              <span>
                <small>Sex</small>
                <strong>{selectedPatient.sex}</strong>
              </span>
              <span>
                <small>Phone</small>
                <strong>{selectedPatient.phone || "Not recorded"}</strong>
              </span>
              <span>
                <small>Email</small>
                <strong>{selectedPatient.email || "Not recorded"}</strong>
              </span>
              <span>
                <small>City</small>
                <strong>{selectedPatient.city || "Not recorded"}</strong>
              </span>
              <span>
                <small>Blood group</small>
                <strong>{selectedPatient.blood_group || "Not recorded"}</strong>
              </span>
            </div>
            <section className="patient-contact-section">
              <h3>Emergency contacts</h3>
              {contacts.length ? (
                <ul className="patient-contact-list">
                  {contacts.map((contact) => (
                    <li key={contact.id}>
                      <strong>{contact.full_name}</strong>
                      <span>
                        {[contact.relationship, contact.phone].filter(Boolean).join(" · ")}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="patient-contact-empty">No emergency contact recorded.</p>
              )}
              {canWrite && (
                <form className="patient-contact-form" onSubmit={addEmergencyContact}>
                  <label>
                    Contact name
                    <input
                      maxLength={150}
                      onChange={(e) =>
                        setContactForm({ ...contactForm, full_name: e.target.value })
                      }
                      required
                      value={contactForm.full_name}
                    />
                  </label>
                  <label>
                    Relationship
                    <input
                      maxLength={80}
                      onChange={(e) =>
                        setContactForm({ ...contactForm, relationship: e.target.value })
                      }
                      value={contactForm.relationship}
                    />
                  </label>
                  <label>
                    Phone
                    <input
                      maxLength={40}
                      onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                      required
                      type="tel"
                      value={contactForm.phone}
                    />
                  </label>
                  <button
                    className="app-button app-button-primary"
                    disabled={savingContact}
                    type="submit"
                  >
                    {savingContact ? "Saving…" : "Add contact"}
                  </button>
                </form>
              )}
            </section>
          </section>
        </div>
      )}
    </div>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}
