import { hashPassword } from "./password";
import { readDatabase } from "./store";

export type LocalSession = { user: { id: string; email: string } };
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

const SESSION_KEY = "brightward-clinic.session.v1";
const authListeners = new Set<LocalAuthListener>();
let storageListenerInstalled = false;

function readSession(): LocalSession | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LocalSession;
  } catch {
    return null;
  }
}

function writeSession(session: LocalSession | null): void {
  if (session)
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else window.localStorage.removeItem(SESSION_KEY);
}

function emitAuthEvent(event: LocalAuthEvent): void {
  const session = readSession();
  for (const listener of authListeners) listener(event, session);
}

function installStorageListener(): void {
  if (storageListenerInstalled) return;
  storageListenerInstalled = true;
  // Sign-in and sign-out in one tab should reach the others.
  window.addEventListener("storage", (event) => {
    if (event.key === SESSION_KEY)
      emitAuthEvent(readSession() ? "SIGNED_IN" : "SIGNED_OUT");
  });
}

function authError(message: string, status: number): LocalAuthError {
  return { name: "LocalAuthError", message, status };
}

export function getCurrentUserId(): string | null {
  return readSession()?.user.id ?? null;
}

export const localAuth = {
  async getSession(): Promise<AuthResult<{ session: LocalSession | null }>> {
    return { data: { session: readSession() }, error: null };
  },

  async signInWithPassword({
    email,
    password,
  }: {
    email: string;
    password: string;
  }): Promise<AuthResult<{ session: LocalSession | null }>> {
    const db = await readDatabase();
    const account = db.accounts.find(
      (candidate) => candidate.email === email.trim().toLowerCase(),
    );
    if (
      !account ||
      (await hashPassword(password, account.passwordSalt)) !==
        account.passwordHash
    ) {
      return {
        data: { session: null as LocalSession | null },
        error: authError("Invalid login credentials", 400),
      };
    }

    const session: LocalSession = {
      user: { id: account.id, email: account.email },
    };
    writeSession(session);
    emitAuthEvent("SIGNED_IN");
    return { data: { session }, error: null };
  },

  async signOut(): Promise<{ error: LocalAuthError | null }> {
    writeSession(null);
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

  async resetPasswordForEmail(
    _email: string,
    _options?: { redirectTo?: string },
  ): Promise<AuthResult<Record<string, never>>> {
    return {
      data: {},
      error: authError(
        "Password reset emails are not available in local demo mode. Sign in with a demo account instead.",
        400,
      ),
    };
  },
};
