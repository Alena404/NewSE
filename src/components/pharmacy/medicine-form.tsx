import { LoaderCircle } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import {
  loadPharmacyCatalog,
  registerMedicine,
  type PharmacyCatalog,
} from "@/lib/local-db/pharmacy";

type ConversionDraft = { enabled: boolean; factor: string };

type MedicineDraft = {
  name: string;
  genericName: string;
  form: string;
  strength: string;
  baseUnitId: string;
  reorderLevel: string;
  unitPrice: string;
  requiresPrescription: boolean;
  conversions: Record<string, ConversionDraft>;
};

const emptyDraft: MedicineDraft = {
  name: "",
  genericName: "",
  form: "",
  strength: "",
  baseUnitId: "",
  reorderLevel: "0",
  unitPrice: "0",
  requiresPrescription: false,
  conversions: {},
};

type MedicineFormProps = {
  onRegistered: () => void;
};

export function MedicineForm({ onRegistered }: MedicineFormProps) {
  const [catalog, setCatalog] = useState<PharmacyCatalog | null>(null);
  const [draft, setDraft] = useState<MedicineDraft>(emptyDraft);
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

  const otherUnits = (catalog?.units ?? []).filter((unit) => unit.id !== draft.baseUnitId);

  function updateConversion(unitId: string, changes: Partial<ConversionDraft>) {
    setDraft((current) => ({
      ...current,
      conversions: {
        ...current.conversions,
        [unitId]: { enabled: false, factor: "", ...current.conversions[unitId], ...changes },
      },
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const conversions = Object.entries(draft.conversions)
        .filter(([, conversion]) => conversion.enabled)
        .map(([unitId, conversion]) => ({ unitId, factorToBase: Number(conversion.factor) }));
      await registerMedicine({
        name: draft.name,
        genericName: draft.genericName || null,
        form: draft.form || null,
        strength: draft.strength || null,
        baseUnitId: draft.baseUnitId,
        reorderLevel: Number(draft.reorderLevel),
        unitPrice: Number(draft.unitPrice),
        requiresPrescription: draft.requiresPrescription,
        conversions,
      });
      setDraft(emptyDraft);
      setSuccess("Medicine registered and ready for stock.");
      onRegistered();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The medicine could not be registered.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="clinical-panel" aria-labelledby="medicine-heading">
      <div className="clinical-section-heading">
        <div>
          <h2 id="medicine-heading">Register a medicine</h2>
          <p>Define the base unit and any larger packs it is sold in.</p>
        </div>
      </div>
      <form className="clinical-form" onSubmit={handleSubmit}>
        <div className="clinical-consultation-grid">
          <label>
            Name
            <input
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              required
              value={draft.name}
            />
          </label>
          <label>
            Generic name
            <input
              onChange={(event) => setDraft({ ...draft, genericName: event.target.value })}
              value={draft.genericName}
            />
          </label>
          <label>
            Form
            <input
              onChange={(event) => setDraft({ ...draft, form: event.target.value })}
              placeholder="e.g. Tablet"
              value={draft.form}
            />
          </label>
          <label>
            Strength
            <input
              onChange={(event) => setDraft({ ...draft, strength: event.target.value })}
              placeholder="e.g. 500 mg"
              value={draft.strength}
            />
          </label>
          <label>
            Base unit
            <select
              onChange={(event) => setDraft({ ...draft, baseUnitId: event.target.value, conversions: {} })}
              required
              value={draft.baseUnitId}
            >
              <option value="">Choose a unit</option>
              {(catalog?.units ?? []).map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Reorder level (base units)
            <input
              min={0}
              onChange={(event) => setDraft({ ...draft, reorderLevel: event.target.value })}
              required
              step={1}
              type="number"
              value={draft.reorderLevel}
            />
          </label>
          <label>
            Unit price (XAF)
            <input
              min={0}
              onChange={(event) => setDraft({ ...draft, unitPrice: event.target.value })}
              step="0.01"
              type="number"
              value={draft.unitPrice}
            />
          </label>
          <label className="lab-result-check">
            <input
              checked={draft.requiresPrescription}
              onChange={(event) => setDraft({ ...draft, requiresPrescription: event.target.checked })}
              type="checkbox"
            />
            Prescription required
          </label>
        </div>

        {draft.baseUnitId && otherUnits.length > 0 && (
          <fieldset className="prescription-line">
            <legend>Larger packs (optional)</legend>
            {otherUnits.map((unit) => {
              const conversion = draft.conversions[unit.id] ?? { enabled: false, factor: "" };
              return (
                <div className="medicine-pack-row" key={unit.id}>
                  <label className="lab-result-check">
                    <input
                      checked={conversion.enabled}
                      onChange={(event) => updateConversion(unit.id, { enabled: event.target.checked })}
                      type="checkbox"
                    />
                    Sold as {unit.name.toLowerCase()}
                  </label>
                  <label>
                    <span className="sr-only">Base units per {unit.name.toLowerCase()}</span>
                    <input
                      disabled={!conversion.enabled}
                      min={1}
                      onChange={(event) => updateConversion(unit.id, { factor: event.target.value })}
                      placeholder="Base units per pack"
                      step={1}
                      type="number"
                      value={conversion.factor}
                    />
                  </label>
                </div>
              );
            })}
          </fieldset>
        )}

        <div className="clinical-form-actions">
          <button className="app-button app-button-primary" disabled={saving || !catalog} type="submit">
            {saving && <LoaderCircle className="spin" size={15} />}
            Register medicine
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
    </section>
  );
}
