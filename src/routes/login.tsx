import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, HeartPulse, LoaderCircle } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { useAuth } from "@/lib/auth-context";
import { consumeSessionExpiredNotice } from "@/lib/local-db/auth";
import { supabase } from "@/lib/local-db/client";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Staff sign in | Brightward Clinic Flow" },
      { name: "description", content: "Secure staff sign in for Brightward Clinic Flow." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const { session, loading: authLoading } = useAuth();
  const navigate = useNavigate({ from: "/login" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (session) void navigate({ to: "/app" });
  }, [session, navigate]);

  useEffect(() => {
    if (consumeSessionExpiredNotice()) {
      setNotice("Your session expired for security. Sign in again to continue.");
    }
  }, []);

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setBusy(false);
    if (signInError) {
      setError(signInError.message);
      return;
    }

    setNotice("Signed in. Opening your workspace…");
    await navigate({ to: "/app" });
  }

  async function handlePasswordReset() {
    if (!email.trim()) {
      setError("Enter your work email first so we can send the reset request.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/login`,
    });
    setBusy(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }
    setNotice(
      "Your reset request was sent to your clinic administrator, who will issue a temporary password.",
    );
  }

  if (authLoading || session) {
    return (
      <main className="auth-page auth-page-loading">
        <LoaderCircle className="auth-spinner" size={24} aria-label="Loading session" />
      </main>
    );
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-heading">
        <Link className="auth-back-link" to="/">
          <ArrowLeft size={15} aria-hidden="true" /> Back to Brightward
        </Link>
        <div className="auth-brand-mark" aria-hidden="true">
          <HeartPulse size={23} />
        </div>
        <p className="auth-eyebrow">Brightward Clinic Flow</p>
        <h1 id="login-heading">Welcome back.</h1>
        <p className="auth-subtitle">Sign in with your clinic staff account to continue.</p>

        <form className="auth-form" onSubmit={handleSignIn}>
          <label htmlFor="staff-email">Work email</label>
          <input
            autoComplete="username"
            id="staff-email"
            name="email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@clinic.com"
            required
            type="email"
            value={email}
          />
          <div className="auth-password-label">
            <label htmlFor="staff-password">Password</label>
            <button className="auth-reset-button" onClick={handlePasswordReset} type="button">
              Forgot password?
            </button>
          </div>
          <input
            autoComplete="current-password"
            id="staff-password"
            name="password"
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            required
            type="password"
            value={password}
          />
          {error && (
            <p className="auth-feedback auth-feedback-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="auth-feedback auth-feedback-success" role="status">
              {notice}
            </p>
          )}
          <button className="auth-submit" disabled={busy} type="submit">
            {busy ? "Please wait…" : "Sign in"}
            {busy ? <LoaderCircle className="auth-spinner" size={16} /> : <ArrowRight size={16} />}
          </button>
        </form>

        <p className="auth-security-note">Staff access is managed by your clinic administrator.</p>
      </section>
    </main>
  );
}
