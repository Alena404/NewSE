import { createFileRoute } from "@tanstack/react-router";
import { Pill, ShieldAlert } from "lucide-react";
import { useState } from "react";

import type { Database } from "@/integrations/supabase/types";
import { DispenseQueue } from "@/components/pharmacy/dispense-queue";
import { MedicineForm } from "@/components/pharmacy/medicine-form";
import { ReceiveStockForm } from "@/components/pharmacy/receive-stock-form";
import { StockMovements } from "@/components/pharmacy/stock-movements";
import { StockOverview } from "@/components/pharmacy/stock-overview";
import { PHARMACY_STAFF_ROLES, STOCK_VIEWER_ROLES } from "@/lib/local-db/pharmacy";
import { useAppAccess } from "@/routes/app";

type AppRole = Database["public"]["Enums"]["app_role"];
type PharmacyTab = "dispense" | "stock" | "receive" | "medicines" | "movements";

export const Route = createFileRoute("/app/pharmacy")({
  component: PharmacyPage,
});

const TAB_LABELS: Record<PharmacyTab, string> = {
  dispense: "Dispense",
  stock: "Stock",
  receive: "Receive stock",
  medicines: "Medicines",
  movements: "Movements",
};

function PharmacyPage() {
  const { roles } = useAppAccess();
  const isStaff = roles.some((role) => PHARMACY_STAFF_ROLES.includes(role as AppRole));
  const canView = roles.some((role) => STOCK_VIEWER_ROLES.includes(role as AppRole));
  const availableTabs: PharmacyTab[] = isStaff
    ? ["dispense", "stock", "receive", "medicines", "movements"]
    : ["stock", "movements"];
  const [activeTab, setActiveTab] = useState<PharmacyTab | null>(null);
  const [stockRevision, setStockRevision] = useState(0);
  const currentTab = activeTab && availableTabs.includes(activeTab) ? activeTab : availableTabs[0];

  return (
    <div className="workspace-page">
      <div className="workspace-page-heading">
        <div>
          <p className="workspace-eyebrow">PHARMACY</p>
          <h1>Pharmacy and inventory</h1>
          <p>Dispense prescriptions, track batches and expiry, receive deliveries and keep reorder levels in view.</p>
        </div>
        <span className="workspace-date">
          <Pill size={18} aria-hidden="true" />
        </span>
      </div>

      {!canView ? (
        <div className="clinical-empty" role="status">
          <ShieldAlert size={22} aria-hidden="true" />
          <strong>Your role does not include pharmacy access.</strong>
          <span>Ask a clinic administrator if you need to view stock.</span>
        </div>
      ) : (
        <>
          <div className="module-tabs" role="tablist" aria-label="Pharmacy sections">
            {availableTabs.map((tab) => (
              <button
                aria-selected={currentTab === tab}
                className={`module-tab${currentTab === tab ? " module-tab-active" : ""}`}
                key={tab}
                onClick={() => setActiveTab(tab)}
                role="tab"
                type="button"
              >
                {TAB_LABELS[tab]}
              </button>
            ))}
          </div>

          {currentTab === "dispense" && <DispenseQueue />}
          {currentTab === "stock" && <StockOverview key={stockRevision} />}
          {currentTab === "receive" && (
            <ReceiveStockForm onReceived={() => setStockRevision((value) => value + 1)} />
          )}
          {currentTab === "medicines" && (
            <MedicineForm onRegistered={() => setStockRevision((value) => value + 1)} />
          )}
          {currentTab === "movements" && <StockMovements />}
        </>
      )}
    </div>
  );
}
