import type { Database } from "@/integrations/supabase/types";
import { createSalt, hashPassword } from "./password";
import { AUDIT_CHANGE, appendAuditEntry } from "./audit";
import { LocalDbError, readDatabase, saveDatabase } from "./store";

type AppRole = Database["public"]["Enums"]["app_role"];

export type NewStaffAccount = {
  fullName: string;
  email: string;
  department: string;
  role: AppRole;
  password: string;
  createdBy: string;
};

const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789#@!";

export function generateTemporaryPassword(length = 12): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(
    bytes,
    (byte) => PASSWORD_ALPHABET[byte % PASSWORD_ALPHABET.length],
  ).join("");
}

export async function resetStaffPassword(input: {
  accountId: string;
  newPassword: string;
  actorId: string;
}): Promise<{ email: string }> {
  if (input.newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new LocalDbError(
      `The temporary password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      "validation",
    );
  }
  const passwordSalt = createSalt();
  const passwordHash = await hashPassword(input.newPassword, passwordSalt);

  const db = await readDatabase();
  const account = db.accounts.find(
    (candidate) => candidate.id === input.accountId,
  );
  if (!account) {
    throw new LocalDbError("That staff account no longer exists.", "not_found");
  }
  account.passwordSalt = passwordSalt;
  account.passwordHash = passwordHash;
  appendAuditEntry(db, {
    action: "password_reset_completed",
    tableName: "auth",
    recordId: account.id,
    userId: input.actorId,
    newData: { email: account.email },
  });
  saveDatabase(db, [AUDIT_CHANGE]);
  return { email: account.email };
}

export async function createStaffAccount(
  input: NewStaffAccount,
): Promise<{ id: string; email: string }> {
  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  const department = input.department.trim();

  if (!fullName) {
    throw new LocalDbError("Enter the staff member's full name.", "validation");
  }
  if (!EMAIL_PATTERN.test(email)) {
    throw new LocalDbError("Enter a valid work email address.", "validation");
  }
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    throw new LocalDbError(
      `The temporary password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      "validation",
    );
  }

  const db = await readDatabase();
  if (db.accounts.some((account) => account.email === email)) {
    throw new LocalDbError(
      "An account with this email already exists.",
      "duplicate_email",
    );
  }
  const roleExists = (db.tables.roles ?? []).some(
    (role) => role["code"] === input.role,
  );
  if (!roleExists) {
    throw new LocalDbError("Choose a role from the list.", "validation");
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordSalt = createSalt();
  db.accounts.push({
    id,
    email,
    passwordSalt,
    passwordHash: await hashPassword(input.password, passwordSalt),
  });
  db.tables.profiles = [
    ...(db.tables.profiles ?? []),
    {
      id,
      full_name: fullName,
      email,
      phone: null,
      department: department || null,
      preferred_language: "en",
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ];
  db.tables.user_roles = [
    ...(db.tables.user_roles ?? []),
    {
      id: crypto.randomUUID(),
      user_id: id,
      role: input.role,
      assigned_by: input.createdBy,
      created_at: now,
    },
  ];

  saveDatabase(db, [
    { table: "profiles", eventType: "INSERT" },
    { table: "user_roles", eventType: "INSERT" },
  ]);
  return { id, email };
}
