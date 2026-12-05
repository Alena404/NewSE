import { LoaderCircle, PackageCheck } from "lucide-react";
import { useEffect, useState } from "react";

import {
  dispensePrescriptionItem,
  loadDispensablePrescriptions,
  type DispensablePrescriptionView,
} from "@/lib/local-db/pharmacy";
import { formatDateTime, formatLabel, formatQuantity } from "@/lib/module-format";

export function DispenseQueue() {
  const [prescriptions, setPrescriptions] = useState<DispensablePrescriptionView[] | null>(null);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    void loadDispensablePrescriptions().then((data) => {
      if (active) setPrescriptions(data);
    });
    return () => {
      active = false;
    };
  }, [revision]);

  async function handleDispense(itemId: string, fallback: number) {
    const quantity = Number(quantities[itemId] ?? fallback);
    setBusyId(itemId);
    setError(null);
    setMessage(null);
    try {
      await dispensePrescriptionItem(itemId, quantity);
      setQuantities((current) => ({ ...current, [itemId]: "" }));
      setMessage("Medicine dispensed and stock updated.");
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Dispensing failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="clinical-panel" aria-labelledby="dispense-heading">
      <div className="clinical-section-heading">
        <div>
          <h2 id="dispense-heading">Prescriptions to dispense</h2>
          <p>Stock is taken from unexpired batches, earliest expiry first.</p>
        </div>
      </div>

      {error && (
        <p className="workspace-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="workspace-success" role="status">
          {message}
        </p>
      )}

      {prescriptions === null ? (
        <p className="clinical-history-empty">
          <LoaderCircle className="spin" size={15} aria-hidden="true" /> Loading prescriptions…
        </p>
      ) : prescriptions.length === 0 ? (
        <div className="clinical-empty">
          <PackageCheck size={22} aria-hidden="true" />
          <strong>No prescriptions waiting.</strong>
          <span>Prescriptions sent from consultations appear here.</span>
        </div>
      ) : (
        <ul className="dispense-list">
          {prescriptions.map((prescription) => (
            <li className="dispense-prescription" key={prescription.id}>
              <div className="lab-request-header">
                <div>
                  <strong>{prescription.patientName}</strong>
                  <span>
                    {prescription.patientNumber} · sent {formatDateTime(prescription.createdAt)}
                  </span>
                </div>
                <span className={`lab-status prescription-status-${prescription.status}`}>
                  {formatLabel(prescription.status)}
                </span>
              </div>
              {prescription.notes && <p className="lab-request-notes">{prescription.notes}</p>}

              <ul className="dispense-items">
                {prescription.items.map((item) => {
                  const remaining = item.remaining;
                  const inputValue = quantities[item.id] ?? "";
                  const busy = busyId === item.id;
                  return (
                    <li className="dispense-item" key={item.id}>
                      <div>
                        <strong>
                          {item.medicineName}
                          {item.strength ? ` ${item.strength}` : ""}
                        </strong>
                        <span>
                          {item.dosage}, {item.frequency}
                          {item.durationDays ? ` · ${item.durationDays} day(s)` : ""}
                        </span>
                        <span>
                          Prescribed {formatQuantity(item.quantity, item.unitName.toLowerCase())} · dispensed{" "}
                          {item.quantityDispensed} · remaining {remaining}
                        </span>
                        <span className={item.availableBase < remaining * item.factorToBase ? "stock-warning" : undefined}>
                          Stock available: {formatQuantity(item.availableBase, item.baseUnitName.toLowerCase())}
                        </span>
                      </div>
                      {remaining > 0 && (
                        <form
                          className="dispense-form"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void handleDispense(item.id, remaining);
                          }}
                        >
                          <label>
                            <span className="sr-only">Quantity to dispense for {item.medicineName}</span>
                            <input
                              max={remaining}
                              min={1}
                              onChange={(event) =>
                                setQuantities((current) => ({ ...current, [item.id]: event.target.value }))
                              }
                              placeholder={String(remaining)}
                              type="number"
                              value={inputValue}
                            />
                          </label>
                          <button className="app-button app-button-primary" disabled={busy} type="submit">
                            {busy && <LoaderCircle className="spin" size={15} />}
                            Dispense
                          </button>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
