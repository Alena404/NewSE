import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { loadStockMovements, type StockMovementView } from "@/lib/local-db/pharmacy";
import { formatDateTime, formatLabel } from "@/lib/module-format";

export function StockMovements() {
  const [movements, setMovements] = useState<StockMovementView[] | null>(null);

  useEffect(() => {
    let active = true;
    void loadStockMovements(100).then((data) => {
      if (active) setMovements(data);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="clinical-panel" aria-labelledby="movements-heading">
      <div className="clinical-section-heading">
        <div>
          <h2 id="movements-heading">Stock movements</h2>
          <p>Every receipt and dispense, newest first. Quantities are in base units.</p>
        </div>
      </div>
      {movements === null ? (
        <p className="clinical-history-empty">
          <LoaderCircle className="spin" size={15} aria-hidden="true" /> Loading movements…
        </p>
      ) : movements.length === 0 ? (
        <p className="clinical-history-empty">No stock movements recorded yet.</p>
      ) : (
        <table className="stock-batch-table">
          <caption className="sr-only">Stock movements</caption>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Medicine</th>
              <th scope="col">Batch</th>
              <th scope="col">Type</th>
              <th scope="col">Quantity</th>
              <th scope="col">Reference</th>
            </tr>
          </thead>
          <tbody>
            {movements.map((movement) => (
              <tr key={movement.id}>
                <td>
                  <time dateTime={movement.createdAt}>{formatDateTime(movement.createdAt)}</time>
                </td>
                <td>{movement.medicineName}</td>
                <td>{movement.batchNumber ?? "—"}</td>
                <td>{formatLabel(movement.movementType)}</td>
                <td className={movement.quantityBase < 0 ? "stock-warning" : undefined}>
                  {movement.quantityBase > 0 ? "+" : ""}
                  {movement.quantityBase} {movement.baseUnitName.toLowerCase()}
                </td>
                <td>{movement.reference ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
