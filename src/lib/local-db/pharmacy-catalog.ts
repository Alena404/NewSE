import type { Row, TableName } from "./store";

type CatalogTables = Partial<Record<TableName, Row[]>>;

function dateOffset(now: string, days: number): string {
  const date = new Date(now);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// Reference data only: units, medicines and opening stock. Expiry dates are relative to
// seeding time so the demo always shows one current batch, one expiring batch and one expired batch.
export function createPharmacyCatalogTables(now: string): CatalogTables {
  const tablet = { id: crypto.randomUUID(), code: "TAB", name: "Tablet" };
  const capsule = { id: crypto.randomUUID(), code: "CAP", name: "Capsule" };
  const box = { id: crypto.randomUUID(), code: "BOX", name: "Box" };

  const paracetamol = {
    id: crypto.randomUUID(),
    name: "Paracetamol",
    generic_name: "Paracetamol",
    form: "Tablet",
    strength: "500 mg",
    base_unit_id: tablet.id,
    reorder_level: 200,
    unit_price: 25,
    requires_prescription: false,
    is_active: true,
    created_at: now,
    updated_at: now,
  };
  const amoxicillin = {
    id: crypto.randomUUID(),
    name: "Amoxicillin",
    generic_name: "Amoxicillin",
    form: "Capsule",
    strength: "500 mg",
    base_unit_id: capsule.id,
    reorder_level: 100,
    unit_price: 60,
    requires_prescription: true,
    is_active: true,
    created_at: now,
    updated_at: now,
  };
  const cotrimoxazole = {
    id: crypto.randomUUID(),
    name: "Cotrimoxazole",
    generic_name: "Sulfamethoxazole / Trimethoprim",
    form: "Tablet",
    strength: "480 mg",
    base_unit_id: tablet.id,
    reorder_level: 150,
    unit_price: 30,
    requires_prescription: true,
    is_active: true,
    created_at: now,
    updated_at: now,
  };

  const batches = [
    {
      medicine: paracetamol,
      batch_number: "PCM-2406",
      quantity: 1200,
      expiry_date: dateOffset(now, 400),
      supplier: "Cameroon Pharma Supply",
      cost_price: 12,
    },
    {
      medicine: paracetamol,
      batch_number: "PCM-2301",
      quantity: 300,
      expiry_date: dateOffset(now, -30),
      supplier: "Cameroon Pharma Supply",
      cost_price: 12,
    },
    {
      medicine: amoxicillin,
      batch_number: "AMX-2511",
      quantity: 40,
      expiry_date: dateOffset(now, 200),
      supplier: "Douala Medical Depot",
      cost_price: 35,
    },
    {
      medicine: cotrimoxazole,
      batch_number: "CTX-2508",
      quantity: 600,
      expiry_date: dateOffset(now, 25),
      supplier: "Douala Medical Depot",
      cost_price: 18,
    },
  ];

  const inventoryBatches = batches.map((batch) => ({
    id: crypto.randomUUID(),
    medicine_id: batch.medicine.id,
    batch_number: batch.batch_number,
    expiry_date: batch.expiry_date,
    quantity_on_hand: batch.quantity,
    supplier: batch.supplier,
    cost_price: batch.cost_price,
    received_at: now,
    received_by: null,
  }));

  const stockMovements = inventoryBatches.map((batch) => ({
    id: crypto.randomUUID(),
    medicine_id: batch.medicine_id,
    batch_id: batch.id,
    movement_type: "receipt",
    quantity_base: batch.quantity_on_hand,
    quantity_in_unit: null,
    unit_id: null,
    prescription_item_id: null,
    reference: "Opening stock",
    notes: null,
    performed_by: null,
    created_at: now,
  }));

  return {
    medicine_units: [tablet, capsule, box],
    medicines: [paracetamol, amoxicillin, cotrimoxazole],
    medicine_unit_conversions: [
      {
        id: crypto.randomUUID(),
        medicine_id: paracetamol.id,
        unit_id: box.id,
        factor_to_base: 100,
      },
      {
        id: crypto.randomUUID(),
        medicine_id: amoxicillin.id,
        unit_id: box.id,
        factor_to_base: 20,
      },
      {
        id: crypto.randomUUID(),
        medicine_id: cotrimoxazole.id,
        unit_id: box.id,
        factor_to_base: 100,
      },
    ],
    inventory_batches: inventoryBatches,
    stock_movements: stockMovements,
  };
}
