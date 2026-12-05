import { AlertTriangle, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

import {
  EXPIRY_WARNING_DAYS,
  loadStockOverview,
  stockStatusOf,
  type StockMedicineView,
  type StockStatus,
} from "@/lib/local-db/pharmacy";
import { formatDate, formatLabel, formatQuantity } from "@/lib/module-format";

const STATUS_LABELS: Record<StockStatus, string> = {
  ok: "In stock",
  low: "Below reorder level",
  expiring: `Expires within ${EXPIRY_WARNING_DAYS} days`,
  expired: "Only expired stock",
};

export function StockOverview() {
  const [medicines, setMedicines] = useState<StockMedicineView[] | null>(null);

  useEffect(() => {
    let active = true;
    void loadStockOverview().then((data) => {
      if (active) setMedicines(data);
    });
    return () => {
      active = false;
    };
  }, []);

  if (medicines === null) {
    return (
      <p className="clinical-history-empty">
        <LoaderCircle className="spin" size={15} aria-hidden="true" /> Loading stock…
      </p>
    );
  }

  const lowCount = medicines.filter((medicine) => medicine.isLow).length;
  const expiringCount = medicines.reduce(
    (count, medicine) => count + medicine.batches.filter((batch) => batch.expiresSoon && !batch.isExpired).length,
    0,
  );
  const expiredCount = medicines.reduce(
    (count, medicine) => count + medicine.batches.filter((batch) => batch.isExpired).length,
    0,
  );

  return (
    <section className="clinical-panel" aria-labelledby="stock-heading">
      <div className="clinical-section-heading">
        <div>
          <h2 id="stock-heading">Stock on hand</h2>
          <p>Quantities are shown in base units. Expired batches are never dispensed.</p>
        </div>
      </div>

      <ul className="stock-alerts" aria-label="Stock alerts">
        <li className={lowCount > 0 ? "stock-alert stock-alert-warning" : "stock-alert"}>
          <AlertTriangle size={15} aria-hidden="true" />
          {lowCount} medicine(s) below reorder level
        </li>
        <li className={expiringCount > 0 ? "stock-alert stock-alert-warning" : "stock-alert"}>
          <AlertTriangle size={15} aria-hidden="true" />
          {expiringCount} batch(es) expiring soon
        </li>
        <li className={expiredCount > 0 ? "stock-alert stock-alert-danger" : "stock-alert"}>
          <AlertTriangle size={15} aria-hidden="true" />
          {expiredCount} expired batch(es) held in stock
        </li>
      </ul>

      <ul className="stock-list">
        {medicines.map((medicine) => {
          const status = stockStatusOf(medicine);
          return (
            <li className="stock-medicine" key={medicine.id}>
              <div className="lab-request-header">
                <div>
                  <strong>
                    {medicine.name}
                    {medicine.strength ? ` ${medicine.strength}` : ""}
                  </strong>
                  <span>
                    {medicine.form ? `${medicine.form} · ` : ""}Reorder level{" "}
                    {formatQuantity(medicine.reorderLevel, medicine.baseUnitName.toLowerCase())}
                  </span>
                </div>
                <span className={`stock-status stock-status-${status}`}>{STATUS_LABELS[status]}</span>
              </div>
              <p className="stock-totals">
                On hand: <strong>{formatQuantity(medicine.onHandBase, medicine.baseUnitName.toLowerCase())}</strong>
                {medicine.nearestExpiry && <> · Next expiry {formatDate(medicine.nearestExpiry)}</>}
                {medicine.expiredBase > 0 && (
                  <>
                    {" "}· <span className="stock-warning">{medicine.expiredBase} expired</span>
                  </>
                )}
              </p>
              {medicine.units.length > 0 && (
                <p className="stock-totals">
                  Also sold as:{" "}
                  {medicine.units
                    .map((unit) => `${unit.name} = ${unit.factorToBase} ${medicine.baseUnitName.toLowerCase()}s`)
                    .join(" · ")}
                </p>
              )}
              {medicine.batches.length > 0 ? (
                <table className="stock-batch-table">
                  <caption className="sr-only">Batches of {medicine.name}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Batch</th>
                      <th scope="col">Expiry</th>
                      <th scope="col">Quantity</th>
                      <th scope="col">Supplier</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {medicine.batches.map((batch) => (
                      <tr key={batch.id}>
                        <td>{batch.batchNumber}</td>
                        <td>{formatDate(batch.expiryDate)}</td>
                        <td>{batch.quantityBase}</td>
                        <td>{batch.supplier ?? "—"}</td>
                        <td>
                          {batch.isExpired ? (
                            <span className="stock-warning">Expired</span>
                          ) : batch.expiresSoon ? (
                            "Expiring soon"
                          ) : (
                            formatLabel("available")
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="clinical-history-empty">No stock held.</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
