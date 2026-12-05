import { AUDIT_CHANGE, appendAuditEntry } from "./audit";
import { hashPassword } from "./password";
import { readDatabase, saveDatabase, type LocalDatabase } from "./store";

export type LocalSession = {
  user: { id: string; email: string };
  issuedAt: number;
  lastActivityAt: number;
};
export type LocalAuthError = {
  name: "LocalAuthError";
  message: string;
  status: number;
};
export type LocalAuthEvent = "INITIAL_SESSION" | "SIGNED_IN" | "SIGNED_OUT";
export type LocalAuthListener = (
  event: LocalAuthEvent,
  session: LocalSession | null,
) => void;
type AuthResult<TData> = { data: TData; error: LocalAuthError | null };

export const SESSION_LIFETIME_MS = 8 * 60 * 60 * 1000;
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const ACTIVITY_WRITE_INTERVAL_MS = 60 * 1000;
const FAILED_SIGN_IN_LIMIT = 5;
const FAILED_SIGN_IN_WINDOW_MS = 15 * 60 * 1000;

const SESSION_KEY = "brightward-clinic.session.v1";
const EXPIRED_NOTICE_KEY = "brightward-clinic.session-expired.v1";
const authListeners = new Set<LocalAuthListener>();
let storageListenerInstalled = false;
let lastKnownUserId: string | null = null;

function parseSession(raw: string | null): LocalSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LocalSession>;
    if (
      !parsed.user ||
      typeof parsed.issuedAt !== "number" ||
      typeof parsed.lastActivityAt !== "number"
    ) {
      return null;
    }
    return parsed as LocalSession;
  } catch {
    return null;
  }
}

function readStoredSession(): LocalSession | null {
  if (typeof window === "undefined") return null;
  return parseSession(window.localStorage.getItem(SESSION_KEY));
}

function isExpired(session: LocalSession, now: number): boolean {
  return (
    now - session.issuedAt > SESSION_LIFETIME_MS ||
    now - session.lastActivityAt > IDLE_TIMEOUT_MS
  );
}

function readSession(): LocalSession | null {
  const session = readStoredSession();
  return session && !isExpired(session, Date.now()) ? session : null;
}

function writeSession(session: LocalSession | null): void {
  if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else window.localStorage.removeItem(SESSION_KEY);
}

function emitAuthEvent(event: LocalAuthEvent): void {
  const session = readSession();
  lastKnownUserId = session?.user.id ?? null;
  for (const listener of authListeners) listener(event, session);
}

function installStorageListener(): void {
  if (storageListenerInstalled) return;
  storageListenerInstalled = true;
  lastKnownUserId = readSession()?.user.id ?? null;
  // Sign-in and sign-out in one tab should reach the others. Activity refreshes the stored
  // session without changing who is signed in, so those writes are ignored here.
  window.addEventListener("storage", (event) => {
    if (event.key !== SESSION_KEY) return;
    const userId = readSession()?.user.id ?? null;
    if (userId === lastKnownUserId) return;
    emitAuthEvent(userId ? "SIGNED_IN" : "SIGNED_OUT");
  });
}

function authError(message: string, status: number): LocalAuthError {
  return { name: "LocalAuthError", message, status };
}

async function recordSessionEvent(
  action: "sign_out" | "session_expired",
  userId: string,
  email: string,
): Promise<void> {
  const db = await readDatabase();
  appendAuditEntry(db, {
    action,
    tableName: "auth",
    recordId: userId,
    userId,
    newData: { email },
  });
  saveDatabase(db, [AUDIT_CHANGE]);
}

function isLockedOut(db: LocalDatabase, email: string, now: number): boolean {
  const recentFailures = (db.tables.audit_logs ?? []).filter(
    (log) =>
      log["action"] === "sign_in_failed" &&
      (log["new_data"] as { email?: unknown } | null)?.email === email &&
      now - Date.parse(String(log["created_at"])) < FAILED_SIGN_IN_WINDOW_MS,
  );
  return recentFailures.length >= FAILED_SIGN_IN_LIMIT;
}

export function getCurrentUserId(): string | null {
  return readSession()?.user.id ?? null;
}

// Extends the session when the user is active. Writes are throttled so that every keystroke
// does not touch storage.
export function recordSessionActivity(): void {
  const session = readSession();
  if (!session) return;
  const now = Date.now();
  if (now - session.lastActivityAt < ACTIVITY_WRITE_INTERVAL_MS) return;
  writeSession({ ...session, lastActivityAt: now });
}

// Ends a session that has passed its absolute lifetime or idle timeout. Returns true when it did.
export function enforceSessionPolicy(): boolean {
  const session = readStoredSession();
  if (!session || !isExpired(session, Date.now())) return false;
  writeSession(null);
  window.sessionStorage.setItem(EXPIRED_NOTICE_KEY, "1");
  void recordSessionEvent("session_expired", session.user.id, session.user.email);
  emitAuthEvent("SIGNED_OUT");
  return true;
}

export function consumeSessionExpiredNotice(): boolean {
  if (typeof window === "undefined") return false;
  const expired = window.sessionStorage.getItem(EXPIRED_NOTICE_KEY) !== null;
  window.sessionStorage.removeItem(EXPIRED_NOTICE_KEY);
  return expired;
}

export const localAuth = {
  async getSession(): Promise<AuthResult<{ session: LocalSession | null }>> {
    enforceSessionPolicy();
    return { data: { session: readSession() }, error: null };
  },

  async signInWithPassword({
    email,
    password,
  }: {
    email: string;
    password: string;
  }): Promise<AuthResult<{ session: LocalSession | null }>> {
    const normalizedEmail = email.trim().toLowerCase();
    const matchedAccount =
      (await readDatabase()).accounts.find(
        (candidate) => candidate.email === normalizedEmail,
      ) ?? null;
    const passwordMatches =
      matchedAccount !== null &&
      (await hashPassword(password, matchedAccount.passwordSalt)) ===
        matchedAccount.passwordHash;

    // Read again after the hash so this write is not based on a copy that has since changed.
    const db = await readDatabase();
    const now = Date.now();
    if (isLockedOut(db, normalizedEmail, now)) {
      return {
        data: { session: null as LocalSession | null },
        error: authError(
          "Too many failed sign-in attempts. Try again in 15 minutes.",
          429,
        ),
      };
    }

    const timestamp = new Date(now).toISOString();
    if (!matchedAccount || !passwordMatches) {
      appendAuditEntry(
        db,
        {
          action: "sign_in_failed",
          tableName: "auth",
          recordId: matchedAccount?.id ?? null,
          userId: matchedAccount?.id ?? null,
          newData: { email: normalizedEmail },
        },
        timestamp,
      );
      saveDatabase(db, [AUDIT_CHANGE]);
      return {
        data: { session: null as LocalSession | null },
        error: authError("Invalid login credentials", 400),
      };
    }

    const session: LocalSession = {
      user: { id: matchedAccount.id, email: matchedAccount.email },
      issuedAt: now,
      lastActivityAt: now,
    };
    appendAuditEntry(
      db,
      {
        action: "sign_in",
        tableName: "auth",
        recordId: matchedAccount.id,
        userId: matchedAccount.id,
        newData: { email: matchedAccount.email },
      },
      timestamp,
    );
    saveDatabase(db, [AUDIT_CHANGE]);
    writeSession(session);
    emitAuthEvent("SIGNED_IN");
    return { data: { session }, error: null };
  },

  async signOut(): Promise<{ error: LocalAuthError | null }> {
    const session = readSession();
    writeSession(null);
    if (session) {
      void recordSessionEvent("sign_out", session.user.id, session.user.email);
    }
    emitAuthEvent("SIGNED_OUT");
    return { error: null };
  },

  onAuthStateChange(listener: LocalAuthListener) {
    installStorageListener();
    authListeners.add(listener);
    queueMicrotask(() => {
      if (authListeners.has(listener))
        listener("INITIAL_SESSION", readSession());
    });
    return {
      data: {
        subscription: {
          unsubscribe: () => {
            authListeners.delete(listener);
          },
        },
      },
    };
  },

  // Email delivery is unavailable offline, so a reset is a request that the clinic's
  // administrator fulfils by issuing a temporary password.
  async resetPasswordForEmail(
    email: string,
    _options?: { redirectTo?: string },
  ): Promise<AuthResult<Record<string, never>>> {
    const normalizedEmail = email.trim().toLowerCase();
    const db = await readDatabase();
    const account = db.accounts.find(
      (candidate) => candidate.email === normalizedEmail,
    );
    appendAuditEntry(db, {
      action: "password_reset_requested",
      tableName: "auth",
      recordId: account?.id ?? null,
      userId: account?.id ?? null,
      newData: { email: normalizedEmail },
    });
    saveDatabase(db, [AUDIT_CHANGE]);
    return { data: {}, error: null };
  },
};
