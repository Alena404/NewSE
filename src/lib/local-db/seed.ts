import type { Database } from "@/integrations/supabase/types";
import { createSalt, hashPassword } from "./password";
import type { LocalAccount, LocalDatabase, Row } from "./store";

type AppRole = Database["public"]["Enums"]["app_role"];

export type DemoStaffMember = {
  role: AppRole;
  fullName: string;
  email: string;
  department: string;
  password: string;
};

// Local demo accounts for testing each role. Passwords are stored hashed in this browser.
export const DEMO_STAFF: readonly DemoStaffMember[] = [
  {
    role: "super_admin",
    fullName: "System Administrator",
    email: "superadmin@brightward.test",
    department: "Administration",
    password: "SuperAdmin#2026",
  },
  {
    role: "medical_director",
    fullName: "Dr. Claire Ndi",
    email: "director@brightward.test",
    department: "Management",
    password: "MedDirector#2026",
  },
  {
    role: "administrator",
    fullName: "Paul Essomba",
    email: "administrator@brightward.test",
    department: "Front Office",
    password: "Administrator#2026",
  },
  {
    role: "doctor",
    fullName: "Dr. Jean Mbida",
    email: "doctor@brightward.test",
    department: "General Medicine",
    password: "Doctor#2026",
  },
  {
    role: "nurse",
    fullName: "Grace Tabi",
    email: "nurse@brightward.test",
    department: "Triage",
    password: "Nurse#2026",
  },
  {
    role: "lab_technician",
    fullName: "Samuel Fotso",
    email: "lab@brightward.test",
    department: "Laboratory",
    password: "LabTech#2026",
  },
  {
    role: "pharmacist",
    fullName: "Ruth Nkeng",
    email: "pharmacist@brightward.test",
    department: "Pharmacy",
    password: "Pharmacist#2026",
  },
  {
    role: "cashier",
    fullName: "Liliane Ateba",
    email: "cashier@brightward.test",
    department: "Billing",
    password: "Cashier#2026",
  },
];

const ROLE_CATALOG: Row[] = [
  {
    code: "super_admin",
    name: "Super Administrator",
    description: "Manage system settings, users, roles and configuration",
  },
  {
    code: "medical_director",
    name: "Medical Director",
    description: "Management dashboards, reports and operational oversight",
  },
  {
    code: "administrator",
    name: "Administrator",
    description: "Billing, financial records and administrative operations",
  },
  {
    code: "doctor",
    name: "Doctor",
    description: "Patient records, consultations, diagnoses and prescriptions",
  },
  {
    code: "nurse",
    name: "Nurse",
    description: "Registration, triage, vital signs and maternity follow-up",
  },
  {
    code: "lab_technician",
    name: "Laboratory Technician",
    description: "Laboratory requests and results",
  },
  {
    code: "pharmacist",
    name: "Pharmacist",
    description: "Dispensing, stock management and expiry tracking",
  },
  {
    code: "cashier",
    name: "Cashier",
    description: "Invoices, payments and daily cash reconciliation",
  },
];

const DEMO_PATIENTS = [
  {
    first_name: "Marie",
    last_name: "Ngono",
    date_of_birth: "1988-04-12",
    sex: "female",
    phone: "+237 677 00 11 22",
    city: "Douala",
  },
  {
    first_name: "Paul",
    last_name: "Kamga",
    date_of_birth: "1975-09-30",
    sex: "male",
    phone: "+237 699 33 44 55",
    city: "Douala",
  },
  {
    first_name: "Aline",
    last_name: "Tchoumi",
    date_of_birth: "2019-02-03",
    sex: "female",
    phone: null,
    city: "Yaoundé",
  },
] as const;

function demoPatientRows(now: string): Row[] {
  return DEMO_PATIENTS.map((patient, index) => ({
    id: crypto.randomUUID(),
    patient_number: `CC-${now.slice(0, 4)}-${String(index + 1).padStart(6, "0")}`,
    first_name: patient.first_name,
    last_name: patient.last_name,
    other_names: null,
    date_of_birth: patient.date_of_birth,
    sex: patient.sex,
    phone: patient.phone,
    phone_normalized: (patient.phone ?? "").replace(/\D/g, ""),
    email: null,
    address: null,
    city: patient.city,
    national_id: null,
    occupation: null,
    marital_status: null,
    blood_group: null,
    insurance_provider: null,
    insurance_number: null,
    notes: null,
    is_active: true,
    created_by: null,
    created_at: now,
    updated_at: now,
  }));
}

export async function createSeedDatabase(): Promise<LocalDatabase> {
  const now = new Date().toISOString();
  const accounts: LocalAccount[] = [];
  const profiles: Row[] = [];
  const userRoles: Row[] = [];

  for (const member of DEMO_STAFF) {
    const id = crypto.randomUUID();
    const passwordSalt = createSalt();
    accounts.push({
      id,
      email: member.email,
      passwordSalt,
      passwordHash: await hashPassword(member.password, passwordSalt),
    });
    profiles.push({
      id,
      full_name: member.fullName,
      email: member.email,
      phone: null,
      department: member.department,
      preferred_language: "en",
      is_active: true,
      created_at: now,
      updated_at: now,
    });
    userRoles.push({
      id: crypto.randomUUID(),
      user_id: id,
      role: member.role,
      assigned_by: null,
      created_at: now,
    });
  }

  const patients = demoPatientRows(now);
  return {
    accounts,
    tables: {
      roles: ROLE_CATALOG,
      profiles,
      user_roles: userRoles,
      patients,
    },
    sequences: { patient_number: patients.length, visit_number: 0 },
  };
}
