import type { Database } from "@/integrations/supabase/types";
import { clinicDate } from "./rules";
import { LocalDbError, readDatabase, type LocalDatabase, type Row } from "./store";
import { runTransaction, type Transaction } from "./transaction";

type AppRole = Database["public"]["Enums"]["app_role"];

export const PHARMACY_STAFF_ROLES: AppRole[] = ["super_admin", "pharmacist"];
export const PRESCRIBER_ROLES: AppRole[] = ["super_admin", "doctor"];
export const STOCK_VIEWER_ROLES: AppRole[] = [
  "super_admin",
  "medical_director",
  "administrator",
  "doctor",
  "pharmacist",
];
export const EXPIRY_WARNING_DAYS = 90;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type PrescriptionLineInput = {
  medicineId: string;
  unitId: string;
  quantity: number;
  dosage: string;
  frequency: string;
  durationDays: number | null;
  instructions: string | null;
};

export type PrescriptionInput = {
  patientId: string;
  consultationId: string;
  notes: string | null;
  lines: PrescriptionLineInput[];
};

export type ReceiveStockInput = {
  medicineId: string;
  unitId: string;
  quantityInUnit: number;
  batchNumber: string;
  expiryDate: string;
  supplier: string | null;
  costPrice: number | null;
};

export type MedicineInput = {
  name: string;
  genericName: string | null;
  form: string | null;
  strength: string | null;
  baseUnitId: string;
  reorderLevel: number;
  unitPrice: number;
  requiresPrescription: boolean;
  conversions: { unitId: string; factorToBase: number }[];
};

export type StockStatus = "ok" | "low" | "expiring" | "expired";

export type StockBatchView = {
  id: string;
  batchNumber: string;
  expiryDate: string;
  quantityBase: number;
  supplier: string | null;
  isExpired: boolean;
  expiresSoon: boolean;
};

export type StockMedicineView = {
  id: string;
  name: string;
  strength: string | null;
  form: string | null;
  baseUnitName: string;
  reorderLevel: number;
  onHandBase: number;
  expiredBase: number;
  nearestExpiry: string | null;
  isLow: boolean;
  batches: StockBatchView[];
  units: { name: string; factorToBase: number }[];
};

export type DispensableItemView = {
  id: string;
  medicineName: string;
  strength: string | null;
  unitName: string;
  quantity: number;
  quantityDispensed: number;
  remaining: number;
  dosage: string;
  frequency: string;
  durationDays: number | null;
  instructions: string | null;
  baseUnitName: string;
  factorToBase: number;
  availableBase: number;
};

export type DispensablePrescriptionView = {
  id: string;
  patientName: string;
  patientNumber: string;
  createdAt: string;
  status: string;
  notes: string | null;
  items: DispensableItemView[];
};

export type StockMovementView = {
  id: string;
  createdAt: string;
  medicineName: string;
  batchNumber: string | null;
  movementType: string;
  quantityBase: number;
  baseUnitName: string;
  reference: string | null;
};

export type PharmacyCatalog = {
  units: { id: string; name: string }[];
  medicines: {
    id: string;
    name: string;
    strength: string | null;
    baseUnitId: string;
    requiresPrescription: boolean;
  }[];
  conversions: { medicineId: string; unitId: string; factorToBase: number }[];
};

function assertRole(tx: Transaction, roles: AppRole[], message: string): void {
  if (!tx.hasAnyRole(roles)) throw new LocalDbError(message, "42501");
}

function requirePositiveInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new LocalDbError(`${label} must be a whole number greater than zero.`, "P0001");
  }
}

function requireText(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new LocalDbError(`${label} is required.`, "P0001");
  return trimmed;
}

function activeMedicine(tx: Transaction, medicineId: string): Row {
  return tx.require(
    "medicines",
    (row) => row["id"] === medicineId && row["is_active"] === true,
    "Medicine not found or inactive.",
  );
}

// Converts a unit quantity to base units, e.g. 1 box of 100 tablets gives a factor of 100.
function unitFactor(tx: Transaction, medicine: Row, unitId: string): number {
  if (medicine["base_unit_id"] === unitId) return 1;
  const conversion = tx.require(
    "medicine_unit_conversions",
    (row) => row["medicine_id"] === medicine["id"] && row["unit_id"] === unitId,
    "This unit is not configured for the medicine.",
  );
  return Number(conversion["factor_to_base"]);
}

function unitName(db: LocalDatabase, unitId: unknown): string {
  const unit = (db.tables.medicine_units ?? []).find((row) => row["id"] === unitId);
  return String(unit?.["name"] ?? "Unit");
}

function rowsOf(db: LocalDatabase, table: "patients" | "inventory_batches" | "medicines" | "medicine_unit_conversions" | "medicine_units" | "prescriptions" | "prescription_items" | "stock_movements"): Row[] {
  return db.tables[table] ?? [];
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function createPrescription(input: PrescriptionInput): Promise<Row> {
  return runTransaction((tx) => {
    assertRole(tx, PRESCRIBER_ROLES, "Only doctors can create prescriptions.");
    if (input.lines.length === 0) {
      throw new LocalDbError("Add at least one medicine to the prescription.", "P0001");
    }
    const consultation = tx.require(
      "consultations",
      (row) => row["id"] === input.consultationId,
      "Consultation not found.",
    );
    if (consultation["patient_id"] !== input.patientId) {
      throw new LocalDbError("This consultation belongs to a different patient.", "P0001");
    }

    const prescription = tx.insert("prescriptions", {
      consultation_id: input.consultationId,
      patient_id: input.patientId,
      notes: input.notes?.trim() || null,
      status: "open",
    });
    for (const line of input.lines) {
      const medicine = activeMedicine(tx, line.medicineId);
      requirePositiveInteger(line.quantity, "Quantity");
      unitFactor(tx, medicine, line.unitId);
      tx.insert("prescription_items", {
        prescription_id: prescription["id"],
        medicine_id: line.medicineId,
        unit_id: line.unitId,
        quantity: line.quantity,
        dosage: requireText(line.dosage, "Dosage"),
        frequency: requireText(line.frequency, "Frequency"),
        duration_days: line.durationDays,
        instructions: line.instructions?.trim() || null,
      });
    }
    return prescription;
  });
}

// Dispenses from unexpired batches, earliest expiry first, and records one movement per batch used.
export function dispensePrescriptionItem(prescriptionItemId: string, quantity: number): Promise<void> {
  return runTransaction((tx) => {
    assertRole(tx, PHARMACY_STAFF_ROLES, "Only pharmacy staff can dispense medicines.");
    requirePositiveInteger(quantity, "Quantity to dispense");

    const item = tx.require(
      "prescription_items",
      (row) => row["id"] === prescriptionItemId,
      "Prescription item not found.",
    );
    const prescription = tx.require(
      "prescriptions",
      (row) => row["id"] === item["prescription_id"],
      "Prescription not found.",
    );
    if (prescription["status"] === "cancelled") {
      throw new LocalDbError("This prescription has been cancelled.", "P0001");
    }

    const remaining = Number(item["quantity"]) - Number(item["quantity_dispensed"]);
    if (quantity > remaining) {
      throw new LocalDbError(`Only ${remaining} unit(s) remain on this prescription.`, "P0001");
    }

    const medicine = activeMedicine(tx, String(item["medicine_id"]));
    const factor = unitFactor(tx, medicine, String(item["unit_id"]));
    const neededBase = quantity * factor;
    const today = clinicDate(new Date(tx.now));

    const batches = tx
      .filter(
        "inventory_batches",
        (row) =>
          row["medicine_id"] === medicine["id"] &&
          Number(row["quantity_on_hand"]) > 0 &&
          String(row["expiry_date"]) >= today,
      )
      .sort(
        (left, right) =>
          String(left["expiry_date"]).localeCompare(String(right["expiry_date"])) ||
          String(left["received_at"]).localeCompare(String(right["received_at"])),
      );

    const available = batches.reduce((sum, batch) => sum + Number(batch["quantity_on_hand"]), 0);
    if (available < neededBase) {
      throw new LocalDbError(
        `Insufficient unexpired stock: ${available} base unit(s) available, ${neededBase} required.`,
        "P0001",
      );
    }

    let outstanding = neededBase;
    for (const batch of batches) {
      if (outstanding === 0) break;
      const taken = Math.min(Number(batch["quantity_on_hand"]), outstanding);
      tx.update("inventory_batches", batch, {
        quantity_on_hand: Number(batch["quantity_on_hand"]) - taken,
      });
      tx.insert("stock_movements", {
        medicine_id: medicine["id"],
        batch_id: batch["id"],
        movement_type: "dispense",
        quantity_base: -taken,
        quantity_in_unit: Number.isInteger(taken / factor) ? taken / factor : null,
        unit_id: item["unit_id"],
        prescription_item_id: item["id"],
        reference: `RX-${String(prescription["id"]).slice(0, 8).toUpperCase()}`,
      });
      outstanding -= taken;
    }

    const dispensed = Number(item["quantity_dispensed"]) + quantity;
    tx.update("prescription_items", item, { quantity_dispensed: dispensed });

    const siblings = tx.filter("prescription_items", (row) => row["prescription_id"] === prescription["id"]);
    const complete = siblings.every((row) => {
      const done = row["id"] === item["id"] ? dispensed : Number(row["quantity_dispensed"]);
      return done >= Number(row["quantity"]);
    });
    tx.update("prescriptions", prescription, {
      status: complete ? "dispensed" : "partially_dispensed",
    });
  });
}

export function receiveStock(input: ReceiveStockInput): Promise<void> {
  return runTransaction((tx) => {
    assertRole(tx, PHARMACY_STAFF_ROLES, "Only pharmacy staff can receive stock.");
    requirePositiveInteger(input.quantityInUnit, "Quantity received");
    const batchNumber = requireText(input.batchNumber, "Batch number");
    const today = clinicDate(new Date(tx.now));
    if (!DATE_PATTERN.test(input.expiryDate) || input.expiryDate <= today) {
      throw new LocalDbError("Expiry date must be after today.", "P0001");
    }

    const medicine = activeMedicine(tx, input.medicineId);
    const factor = unitFactor(tx, medicine, input.unitId);
    const quantityBase = input.quantityInUnit * factor;

    const existing = tx.find(
      "inventory_batches",
      (row) => row["medicine_id"] === medicine["id"] && row["batch_number"] === batchNumber,
    );
    let batch: Row;
    if (existing) {
      if (String(existing["expiry_date"]) !== input.expiryDate) {
        throw new LocalDbError(
          "This batch number already exists with a different expiry date.",
          "23505",
        );
      }
      tx.update("inventory_batches", existing, {
        quantity_on_hand: Number(existing["quantity_on_hand"]) + quantityBase,
      });
      batch = existing;
    } else {
      batch = tx.insert("inventory_batches", {
        medicine_id: medicine["id"],
        batch_number: batchNumber,
        expiry_date: input.expiryDate,
        supplier: input.supplier?.trim() || null,
        cost_price: input.costPrice,
        quantity_on_hand: quantityBase,
      });
    }

    tx.insert("stock_movements", {
      medicine_id: medicine["id"],
      batch_id: batch["id"],
      movement_type: "receipt",
      quantity_base: quantityBase,
      quantity_in_unit: input.quantityInUnit,
      unit_id: input.unitId,
      reference: batchNumber,
    });
  });
}

export function registerMedicine(input: MedicineInput): Promise<void> {
  return runTransaction((tx) => {
    assertRole(tx, PHARMACY_STAFF_ROLES, "Only pharmacy staff can register medicines.");
    const name = requireText(input.name, "Medicine name");
    if (!Number.isInteger(input.reorderLevel) || input.reorderLevel < 0) {
      throw new LocalDbError("Reorder level must be zero or a whole number.", "P0001");
    }
    if (!Number.isFinite(input.unitPrice) || input.unitPrice < 0) {
      throw new LocalDbError("Unit price cannot be negative.", "P0001");
    }
    const seenUnits = new Set<string>();
    for (const conversion of input.conversions) {
      if (conversion.unitId === input.baseUnitId) {
        throw new LocalDbError("The base unit does not need a conversion.", "P0001");
      }
      if (seenUnits.has(conversion.unitId)) {
        throw new LocalDbError("Each unit can be configured only once.", "P0001");
      }
      requirePositiveInteger(conversion.factorToBase, "Units per conversion");
      seenUnits.add(conversion.unitId);
    }

    const medicine = tx.insert("medicines", {
      name,
      generic_name: input.genericName?.trim() || null,
      form: input.form?.trim() || null,
      strength: input.strength?.trim() || null,
      base_unit_id: input.baseUnitId,
      reorder_level: input.reorderLevel,
      unit_price: input.unitPrice,
      requires_prescription: input.requiresPrescription,
    });
    for (const conversion of input.conversions) {
      tx.insert("medicine_unit_conversions", {
        medicine_id: medicine["id"],
        unit_id: conversion.unitId,
        factor_to_base: conversion.factorToBase,
      });
    }
  });
}

export async function loadPharmacyCatalog(): Promise<PharmacyCatalog> {
  const db = await readDatabase();
  return {
    units: rowsOf(db, "medicine_units").map((unit) => ({
      id: String(unit["id"]),
      name: String(unit["name"]),
    })),
    medicines: rowsOf(db, "medicines")
      .filter((medicine) => medicine["is_active"] === true)
      .map((medicine) => ({
        id: String(medicine["id"]),
        name: String(medicine["name"]),
        strength: (medicine["strength"] as string | null) ?? null,
        baseUnitId: String(medicine["base_unit_id"]),
        requiresPrescription: medicine["requires_prescription"] === true,
      }))
      .sort((left, right) => left.name.localeCompare(right.name)),
    conversions: rowsOf(db, "medicine_unit_conversions").map((conversion) => ({
      medicineId: String(conversion["medicine_id"]),
      unitId: String(conversion["unit_id"]),
      factorToBase: Number(conversion["factor_to_base"]),
    })),
  };
}

export async function loadStockOverview(): Promise<StockMedicineView[]> {
  const db = await readDatabase();
  const today = clinicDate();
  const warningDate = addDays(today, EXPIRY_WARNING_DAYS);

  return rowsOf(db, "medicines")
    .filter((medicine) => medicine["is_active"] === true)
    .sort((left, right) => String(left["name"]).localeCompare(String(right["name"])))
    .map((medicine) => {
      const batches = rowsOf(db, "inventory_batches")
        .filter((batch) => batch["medicine_id"] === medicine["id"] && Number(batch["quantity_on_hand"]) > 0)
        .sort((left, right) => String(left["expiry_date"]).localeCompare(String(right["expiry_date"])))
        .map<StockBatchView>((batch) => {
          const expiry = String(batch["expiry_date"]);
          return {
            id: String(batch["id"]),
            batchNumber: String(batch["batch_number"]),
            expiryDate: expiry,
            quantityBase: Number(batch["quantity_on_hand"]),
            supplier: (batch["supplier"] as string | null) ?? null,
            isExpired: expiry < today,
            expiresSoon: expiry >= today && expiry <= warningDate,
          };
        });
      const usable = batches.filter((batch) => !batch.isExpired);
      const onHandBase = usable.reduce((sum, batch) => sum + batch.quantityBase, 0);
      const expiredBase = batches
        .filter((batch) => batch.isExpired)
        .reduce((sum, batch) => sum + batch.quantityBase, 0);
      const reorderLevel = Number(medicine["reorder_level"]);

      return {
        id: String(medicine["id"]),
        name: String(medicine["name"]),
        strength: (medicine["strength"] as string | null) ?? null,
        form: (medicine["form"] as string | null) ?? null,
        baseUnitName: unitName(db, medicine["base_unit_id"]),
        reorderLevel,
        onHandBase,
        expiredBase,
        nearestExpiry: usable[0]?.expiryDate ?? null,
        isLow: onHandBase < reorderLevel,
        batches,
        units: rowsOf(db, "medicine_unit_conversions")
          .filter((conversion) => conversion["medicine_id"] === medicine["id"])
          .map((conversion) => ({
            name: unitName(db, conversion["unit_id"]),
            factorToBase: Number(conversion["factor_to_base"]),
          })),
      };
    });
}

export async function loadDispensablePrescriptions(): Promise<DispensablePrescriptionView[]> {
  const db = await readDatabase();
  const today = clinicDate();

  return rowsOf(db, "prescriptions")
    .filter((prescription) => ["open", "partially_dispensed"].includes(String(prescription["status"])))
    .sort((left, right) => String(left["created_at"]).localeCompare(String(right["created_at"])))
    .map((prescription) => {
      const patient = rowsOf(db, "patients").find((row) => row["id"] === prescription["patient_id"]);
      const items = rowsOf(db, "prescription_items")
        .filter((item) => item["prescription_id"] === prescription["id"])
        .map<DispensableItemView>((item) => {
          const medicine = rowsOf(db, "medicines").find((row) => row["id"] === item["medicine_id"]);
          const baseUnitId = medicine?.["base_unit_id"];
          const factorToBase =
            item["unit_id"] === baseUnitId
              ? 1
              : Number(
                  rowsOf(db, "medicine_unit_conversions").find(
                    (row) => row["medicine_id"] === item["medicine_id"] && row["unit_id"] === item["unit_id"],
                  )?.["factor_to_base"] ?? 1,
                );
          const availableBase = rowsOf(db, "inventory_batches")
            .filter(
              (batch) =>
                batch["medicine_id"] === item["medicine_id"] &&
                String(batch["expiry_date"]) >= today,
            )
            .reduce((sum, batch) => sum + Number(batch["quantity_on_hand"]), 0);
          const remaining = Number(item["quantity"]) - Number(item["quantity_dispensed"]);
          return {
            id: String(item["id"]),
            medicineName: String(medicine?.["name"] ?? "Unknown medicine"),
            strength: (medicine?.["strength"] as string | null) ?? null,
            unitName: unitName(db, item["unit_id"]),
            quantity: Number(item["quantity"]),
            quantityDispensed: Number(item["quantity_dispensed"]),
            remaining,
            dosage: String(item["dosage"]),
            frequency: String(item["frequency"]),
            durationDays: (item["duration_days"] as number | null) ?? null,
            instructions: (item["instructions"] as string | null) ?? null,
            baseUnitName: unitName(db, baseUnitId),
            factorToBase,
            availableBase,
          };
        });

      return {
        id: String(prescription["id"]),
        patientName: patient ? `${patient["first_name"]} ${patient["last_name"]}` : "Unknown patient",
        patientNumber: String(patient?.["patient_number"] ?? ""),
        createdAt: String(prescription["created_at"]),
        status: String(prescription["status"]),
        notes: (prescription["notes"] as string | null) ?? null,
        items,
      };
    })
    .filter((prescription) => prescription.items.some((item) => item.remaining > 0));
}

export async function loadStockMovements(limit = 100): Promise<StockMovementView[]> {
  const db = await readDatabase();
  return rowsOf(db, "stock_movements")
    .sort((left, right) => String(right["created_at"]).localeCompare(String(left["created_at"])))
    .slice(0, limit)
    .map((movement) => {
      const medicine = rowsOf(db, "medicines").find((row) => row["id"] === movement["medicine_id"]);
      const batch = rowsOf(db, "inventory_batches").find((row) => row["id"] === movement["batch_id"]);
      return {
        id: String(movement["id"]),
        createdAt: String(movement["created_at"]),
        medicineName: String(medicine?.["name"] ?? "Unknown medicine"),
        batchNumber: (batch?.["batch_number"] as string | undefined) ?? null,
        movementType: String(movement["movement_type"]),
        quantityBase: Number(movement["quantity_base"]),
        baseUnitName: unitName(db, medicine?.["base_unit_id"]),
        reference: (movement["reference"] as string | null) ?? null,
      };
    });
}

export function stockStatusOf(medicine: StockMedicineView): StockStatus {
  if (medicine.onHandBase === 0 && medicine.expiredBase > 0) return "expired";
  if (medicine.isLow) return "low";
  if (medicine.batches.some((batch) => batch.expiresSoon)) return "expiring";
  return "ok";
}
