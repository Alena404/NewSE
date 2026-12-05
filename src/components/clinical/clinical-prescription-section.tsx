import { LoaderCircle, Pill } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { supabase } from "@/lib/local-db/client";
import {
  createPrescription,
  loadPharmacyCatalog,
  type PharmacyCatalog,
  type PrescriptionLineInput,
} from "@/lib/local-db/pharmacy";
import { formatDateTime, formatLabel } from "@/lib/module-format";

type ClinicalPrescriptionSectionProps = {
  patientId: string;
  consultationId: string;
  canPrescribe: boolean;
};

type PrescriptionRecord = {
  id: string;
  status: string;
  created_at: string;
  notes: string | null;
  items: {
    id: string;
    medicine_id: string;
    unit_id: string;
    quantity: number;
    quantity_dispensed: number;
    dosage: string;
    frequency: string;
    duration_days: number | null;
  }[];
};

type LineForm = {
  medicineId: string;
  unitId: string;
  quantity: string;
  dosage: string;
  frequency: string;
  durationDays: string;
  instructions: string;
};

const emptyLine: LineForm = {
  medicineId: "",
  unitId: "",
  quantity: "",
  dosage: "",
  frequency: "",
  durationDays: "",
  instructions: "",
};

export function ClinicalPrescriptionSection({
  patientId,
  consultationId,
  canPrescribe,
}: ClinicalPrescriptionSectionProps) {
  const [catalog, setCatalog] = useState<PharmacyCatalog | null>(null);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[] | null>(null);
  const [lines, setLines] = useState<LineForm[]>([emptyLine]);
  const [notes, setNotes] = useState("");
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadPharmacyCatalog().then((data) => {
      if (active) setCatalog(data);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void supabase
      .from("prescriptions")
      .select("id, status, created_at, notes")
      .eq("consultation_id", consultationId)
      .order("created_at", { ascending: false })
      .then(async ({ data, error: prescriptionError }) => {
        if (!active) return;
        if (prescriptionError || !data) {
          setError(prescriptionError?.message ?? "Prescriptions could not be loaded.");
          return;
        }
        const ids = data.map((prescription) => prescription.id);
        const { data: items } =
          ids.length > 0
            ? await supabase
                .from("prescription_items")
                .select("id, prescription_id, medicine_id, unit_id, quantity, quantity_dispensed, dosage, frequency, duration_days")
                .in("prescription_id", ids)
            : { data: [] };
        if (!active) return;
        setPrescriptions(
          data.map((prescription) => ({
            ...prescription,
            items: (items ?? []).filter((item) => item.prescription_id === prescription.id),
          })),
        );
      });
    return () => {
      active = false;
    };
  }, [consultationId, revision]);

  function updateLine(index: number, changes: Partial<LineForm>) {
    setLines((current) => current.map((line, position) => (position === index ? { ...line, ...changes } : line)));
  }

  function unitOptions(medicineId: string) {
    if (!catalog) return [];
    const medicine = catalog.medicines.find((item) => item.id === medicineId);
    if (!medicine) return [];
    const base = catalog.units.find((unit) => unit.id === medicine.baseUnitId);
    const conversions = catalog.conversions
      .filter((conversion) => conversion.medicineId === medicineId)
      .map((conversion) => ({
        id: conversion.unitId,
        name: catalog.units.find((unit) => unit.id === conversion.unitId)?.name ?? "Unit",
      }));
    return base ? [{ id: base.id, name: base.name }, ...conversions] : conversions;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const payload: PrescriptionLineInput[] = lines.map((line) => ({
        medicineId: line.medicineId,
        unitId: line.unitId,
        quantity: Number(line.quantity),
        dosage: line.dosage,
        frequency: line.frequency,
        durationDays: line.durationDays.trim() ? Number(line.durationDays) : null,
        instructions: line.instructions || null,
      }));
      await createPrescription({
        patientId,
        consultationId,
        notes,
        lines: payload,
      });
      setLines([emptyLine]);
      setNotes("");
      setSuccess("Prescription sent to the pharmacy.");
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The prescription could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="clinical-panel" aria-labelledby="clinical-prescription-heading">
      <div className="clinical-section-heading">
        <div>
          <h2 id="clinical-prescription-heading">Prescriptions</h2>
          <p>Prescribe medicines for this consultation. The pharmacy dispenses from them.</p>
        </div>
      </div>

      {canPrescribe ? (
        <form className="clinical-form" onSubmit={handleSubmit}>
          {lines.map((line, index) => {
            const options = unitOptions(line.medicineId);
            return (
              <fieldset className="prescription-line" key={index}>
                <legend>Medicine {index + 1}</legend>
                <div className="clinical-consultation-grid">
                  <label>
                    Medicine
                    <select
                      onChange={(event) =>
                        updateLine(index, { medicineId: event.target.value, unitId: "" })
                      }
                      required
                      value={line.medicineId}
                    >
                      <option value="">Choose a medicine</option>
                      {(catalog?.medicines ?? []).map((medicine) => (
                        <option key={medicine.id} value={medicine.id}>
                          {medicine.name}
                          {medicine.strength ? ` ${medicine.strength}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Dispensed unit
                    <select
                      onChange={(event) => updateLine(index, { unitId: event.target.value })}
                      required
                      value={line.unitId}
                    >
                      <option value="">Choose a unit</option>
                      {options.map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          {unit.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Quantity
                    <input
                      min={1}
                      onChange={(event) => updateLine(index, { quantity: event.target.value })}
                      required
                      step={1}
                      type="number"
                      value={line.quantity}
                    />
                  </label>
                  <label>
                    Dosage
                    <input
                      onChange={(event) => updateLine(index, { dosage: event.target.value })}
                      placeholder="e.g. 1 tablet"
                      required
                      value={line.dosage}
                    />
                  </label>
                  <label>
                    Frequency
                    <input
                      onChange={(event) => updateLine(index, { frequency: event.target.value })}
                      placeholder="e.g. three times daily"
                      required
                      value={line.frequency}
                    />
                  </label>
                  <label>
                    Duration (days)
                    <input
                      min={1}
                      onChange={(event) => updateLine(index, { durationDays: event.target.value })}
                      type="number"
                      value={line.durationDays}
                    />
                  </label>
                  <label className="clinical-field-wide">
                    Instructions
                    <input
                      onChange={(event) => updateLine(index, { instructions: event.target.value })}
                      value={line.instructions}
                    />
                  </label>
                </div>
              </fieldset>
            );
          })}
          <label className="clinical-field-wide">
            Prescription notes
            <input onChange={(event) => setNotes(event.target.value)} value={notes} />
          </label>
          <div className="clinical-form-actions">
            <button
              className="app-button app-button-secondary"
              onClick={() => setLines((current) => [...current, emptyLine])}
              type="button"
            >
              Add another medicine
            </button>
            <button className="app-button app-button-primary" disabled={saving || !catalog} type="submit">
              {saving && <LoaderCircle className="spin" size={15} />}
              Send prescription
            </button>
          </div>
          {error && (
            <p className="workspace-error" role="alert">
              {error}
            </p>
          )}
          {success && (
            <p className="workspace-success" role="status">
              {success}
            </p>
          )}
        </form>
      ) : (
        <p className="clinical-readonly-note">Your role can view but not prescribe medicines.</p>
      )}

      <div className="clinical-history">
        <h3>Prescriptions in this consultation</h3>
        {prescriptions === null ? (
          <p className="clinical-history-empty">Loading…</p>
        ) : prescriptions.length === 0 ? (
          <p className="clinical-history-empty">No prescriptions yet.</p>
        ) : (
          <ul className="prescription-list">
            {prescriptions.map((prescription) => (
              <li className="prescription-record" key={prescription.id}>
                <div className="prescription-record-header">
                  <span className={`lab-status prescription-status-${prescription.status}`}>
                    <Pill size={13} aria-hidden="true" /> {formatLabel(prescription.status)}
                  </span>
                  <time dateTime={prescription.created_at}>{formatDateTime(prescription.created_at)}</time>
                </div>
                <ul>
                  {prescription.items.map((item) => (
                    <li key={item.id}>
                      {item.quantity} · {item.dosage}, {item.frequency}
                      {item.duration_days ? ` for ${item.duration_days} day(s)` : ""} ·{" "}
                      {item.quantity_dispensed}/{item.quantity} dispensed
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
