import { LoaderCircle } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import {
  loadPharmacyCatalog,
  receiveStock,
  type PharmacyCatalog,
} from "@/lib/local-db/pharmacy";

type ReceiveForm = {
  medicineId: string;
  unitId: string;
  quantityInUnit: string;
  batchNumber: string;
  expiryDate: string;
  supplier: string;
  costPrice: string;
};

const emptyForm: ReceiveForm = {
  medicineId: "",
  unitId: "",
  quantityInUnit: "",
  batchNumber: "",
  expiryDate: "",
  supplier: "",
  costPrice: "",
};

type ReceiveStockFormProps = {
  onReceived: () => void;
};

export function ReceiveStockForm({ onReceived }: ReceiveStockFormProps) {
  const [catalog, setCatalog] = useState<PharmacyCatalog | null>(null);
  const [form, setForm] = useState<ReceiveForm>(emptyForm);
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

  const unitOptions = (() => {
    if (!catalog) return [];
    const medicine = catalog.medicines.find((item) => item.id === form.medicineId);
    if (!medicine) return [];
    const base = catalog.units.find((unit) => unit.id === medicine.baseUnitId);
    const conversions = catalog.conversions
      .filter((conversion) => conversion.medicineId === medicine.id)
      .map((conversion) => catalog.units.find((unit) => unit.id === conversion.unitId))
      .filter((unit): unit is { id: string; name: string } => unit !== undefined);
    return base ? [base, ...conversions] : conversions;
  })();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await receiveStock({
        medicineId: form.medicineId,
        unitId: form.unitId,
        quantityInUnit: Number(form.quantityInUnit),
        batchNumber: form.batchNumber,
        expiryDate: form.expiryDate,
        supplier: form.supplier || null,
        costPrice: form.costPrice.trim() ? Number(form.costPrice) : null,
      });
      setForm(emptyForm);
      setSuccess("Stock received into the batch.");
      onReceived();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Stock could not be received.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="clinical-panel" aria-labelledby="receive-heading">
      <div className="clinical-section-heading">
        <div>
          <h2 id="receive-heading">Receive stock</h2>
          <p>Record a delivery against its batch number and expiry date.</p>
        </div>
      </div>
      <form className="clinical-form" onSubmit={handleSubmit}>
        <div className="clinical-consultation-grid">
          <label>
            Medicine
            <select
              onChange={(event) => setForm({ ...form, medicineId: event.target.value, unitId: "" })}
              required
              value={form.medicineId}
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
            Received as
            <select
              onChange={(event) => setForm({ ...form, unitId: event.target.value })}
              required
              value={form.unitId}
            >
              <option value="">Choose a unit</option>
              {unitOptions.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Quantity received
            <input
              min={1}
              onChange={(event) => setForm({ ...form, quantityInUnit: event.target.value })}
              required
              step={1}
              type="number"
              value={form.quantityInUnit}
            />
          </label>
          <label>
            Batch number
            <input
              onChange={(event) => setForm({ ...form, batchNumber: event.target.value })}
              required
              value={form.batchNumber}
            />
          </label>
          <label>
            Expiry date
            <input
              onChange={(event) => setForm({ ...form, expiryDate: event.target.value })}
              required
              type="date"
              value={form.expiryDate}
            />
          </label>
          <label>
            Supplier
            <input onChange={(event) => setForm({ ...form, supplier: event.target.value })} value={form.supplier} />
          </label>
          <label>
            Cost per base unit (XAF)
            <input
              min={0}
              onChange={(event) => setForm({ ...form, costPrice: event.target.value })}
              step="0.01"
              type="number"
              value={form.costPrice}
            />
          </label>
        </div>
        <div className="clinical-form-actions">
          <button className="app-button app-button-primary" disabled={saving || !catalog} type="submit">
            {saving && <LoaderCircle className="spin" size={15} />}
            Receive stock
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
