import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import {
  Activity,
  CalendarDays,
  ChevronDown,
  ClipboardPlus,
  FileText,
  FlaskConical,
  HeartPulse,
  LogOut,
  Menu,
  Pill,
  Settings,
  Shield,
  Users,
} from "lucide-react";
import { createContext, useContext, useEffect, useState } from "react";
import type { Database } from "@/integrations/supabase/types";

import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/lib/local-db/client";
import { OfflineStatus } from "@/components/offline/offline-status";

type AppRole = Database["public"]["Enums"]["app_role"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];

const AppAccessContext = createContext<{ roles: AppRole[]; profile: Profile } | null>(null);

export function useAppAccess() {
  const access = useContext(AppAccessContext);
  if (!access) throw new Error("useAppAccess must be used within the clinic workspace");
  return access;
}

export const Route = createFileRoute("/app")({
  component: AppLayout,
});

export function AppLayout() {
  const { session, loading: authLoading, error: authError } = useAuth();
  const navigate = useNavigate({ from: "/app" });
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && !session) void navigate({ to: "/login" });
  }, [authLoading, session, navigate]);

  useEffect(() => {
    if (!session) {
      setLoadingProfile(false);
      return;
    }
    let active = true;
    setLoadingProfile(true);
    setProfileError(null);

    void Promise.all([
      supabase.from("profiles").select("*").eq("id", session.user.id).single(),
      supabase.from("user_roles").select("role").eq("user_id", session.user.id),
    ]).then(([profileResult, rolesResult]) => {
      if (!active) return;
      if (profileResult.error) setProfileError(profileResult.error.message);
      else setProfile(profileResult.data);
      if (rolesResult.error) {
        setProfileError(rolesResult.error.message);
      } else {
        setRoles(rolesResult.data.map((item) => item.role));
      }
      setLoadingProfile(false);
    });

    return () => {
      active = false;
    };
  }, [session]);

  async function handleSignOut() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      setProfileError(error.message);
      return;
    }
    setProfile(null);
    setRoles([]);
    await navigate({ to: "/login" });
  }

  const isSuperAdmin = roles.includes("super_admin");

  if (authLoading || loadingProfile) {
    return (
      <main className="app-loading">
        <span className="app-loading-mark">
          <HeartPulse size={23} />
        </span>
        <p>Opening your clinic workspace…</p>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="app-loading">
        <p>Taking you to staff sign in…</p>
      </main>
    );
  }

  if (authError || profileError) {
    return (
      <main className="app-loading">
        <div className="app-access-card" role="alert">
          <h1>We couldn&apos;t load your clinic access.</h1>
          <p>{authError ?? profileError}</p>
          <button className="app-button app-button-secondary" onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </main>
    );
  }

  if (!profile || !profile.is_active || roles.length === 0) {
    return (
      <main className="app-loading">
        <div className="app-access-card">
          <span className="app-loading-mark">
            <Shield size={23} />
          </span>
          <h1>Access is not ready yet.</h1>
          <p>
            {profile && !profile.is_active
              ? "Your staff account has been deactivated. Contact your clinic administrator."
              : "Your account needs an active staff role before you can open clinic records."}
          </p>
          <button className="app-button app-button-secondary" onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </main>
    );
  }

  const navItems = [
    { to: "/app", label: "Overview", icon: Activity },
    { to: "/app/patients", label: "Patients", icon: Users },
    { to: "/app/appointments", label: "Appointments & queue", icon: CalendarDays },
    ...(roles.some((role) => ["super_admin", "medical_director", "doctor", "nurse"].includes(role))
      ? [{ to: "/app/clinical", label: "Clinical records", icon: ClipboardPlus }]
      : []),
    ...(roles.some((role) => ["super_admin", "medical_director", "doctor", "lab_technician"].includes(role))
      ? [{ to: "/app/laboratory", label: "Laboratory", icon: FlaskConical }]
      : []),
    ...(roles.some((role) =>
      ["super_admin", "medical_director", "administrator", "doctor", "pharmacist"].includes(role),
    )
      ? [{ to: "/app/pharmacy", label: "Pharmacy & inventory", icon: Pill }]
      : []),
    ...(roles.some((role) => ["super_admin", "medical_director", "administrator"].includes(role))
      ? [{ to: "/app/reports", label: "Reports", icon: FileText }]
      : []),
    ...(isSuperAdmin ? [{ to: "/app/users", label: "Staff access", icon: Settings }] : []),
  ];

  return (
    <div className="app-shell">
      <aside className={`app-sidebar${mobileMenuOpen ? " app-sidebar-open" : ""}`}>
        <Link className="app-brand" to="/app">
          <span className="app-brand-mark">
            <HeartPulse size={21} />
          </span>
          <span>
            Brightward<small>Clinic Flow</small>
          </span>
        </Link>
        <p className="app-nav-label">WORKSPACE</p>
        <nav className="app-nav" aria-label="Clinic workspace">
          {navItems.map(({ to, label, icon: Icon }) => (
            <Link
              activeOptions={{ exact: to === "/app" }}
              activeProps={{ className: "app-nav-link app-nav-link-active" }}
              className="app-nav-link"
              key={to}
              onClick={() => setMobileMenuOpen(false)}
              to={to}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="app-sidebar-bottom">
          <div className="app-user-card">
            <span className="app-user-avatar">
              {(profile.full_name || profile.email || "S").slice(0, 1).toUpperCase()}
            </span>
            <span className="app-user-details">
              <strong>{profile.full_name || "Clinic staff"}</strong>
              <small>{roles.map(formatRole).join(" · ")}</small>
            </span>
            <ChevronDown size={15} aria-hidden="true" />
          </div>
          <button className="app-sign-out" onClick={handleSignOut}>
            <LogOut size={17} aria-hidden="true" /> Sign out
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <button
            aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"}
            className="app-mobile-menu"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            type="button"
          >
            <Menu size={20} />
          </button>
          <div className="app-breadcrumb">
            <span>Brightward</span>
            <span>/</span>
            <strong>Clinic workspace</strong>
          </div>
          <div className="app-topbar-profile">
            <OfflineStatus />
            <span>{profile.department || (roles[0] ? formatRole(roles[0]) : "Staff")}</span>
          </div>
        </header>
        <div className="app-content">
          <AppAccessContext.Provider value={{ roles, profile }}>
            <Outlet />
          </AppAccessContext.Provider>
        </div>
      </div>
      {mobileMenuOpen && (
        <button
          aria-label="Close navigation"
          className="app-sidebar-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          type="button"
        />
      )}
    </div>
  );
}

export function formatRole(role: AppRole) {
  return role.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function roleLabel(role: AppRole) {
  return formatRole(role);
}
