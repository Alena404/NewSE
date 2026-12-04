import { createFileRoute } from "@tanstack/react-router";
import { Check, LoaderCircle, Search, ShieldCheck, UserRound, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Database } from "@/integrations/supabase/types";

import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { roleLabel, useAppAccess } from "@/routes/app";

type AppRole = Database["public"]["Enums"]["app_role"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type Role = Database["public"]["Tables"]["roles"]["Row"];
type UserRole = Database["public"]["Tables"]["user_roles"]["Row"];

export const Route = createFileRoute("/app/users")({
  component: StaffAccessPage,
});

function StaffAccessPage() {
  const { session } = useAuth();
  const { roles: currentRoles } = useAppAccess();
  const isSuperAdmin = currentRoles.includes("super_admin");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [userRoles, setUserRoles] = useState<UserRole[]>([]);
  const [availableRoles, setAvailableRoles] = useState<Role[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadStaff() {
    setLoading(true);
    setError(null);
    const [profileResult, roleResult, availableRoleResult] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("user_roles").select("*"),
      supabase.from("roles").select("*").order("name"),
    ]);

    const failure = profileResult.error ?? roleResult.error ?? availableRoleResult.error;
    if (failure) {
      setError(failure.message);
      setLoading(false);
      return;
    }

    setProfiles(profileResult.data ?? []);
    setUserRoles(roleResult.data ?? []);
    setAvailableRoles(availableRoleResult.data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    if (session && isSuperAdmin) void loadStaff();
    else setLoading(false);
  }, [session, isSuperAdmin]);

  const filteredProfiles = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return profiles;
    return profiles.filter((profile) =>
      [profile.full_name, profile.email, profile.department, profile.phone].some((value) =>
        value?.toLowerCase().includes(normalized),
      ),
    );
  }, [profiles, search]);

  function rolesFor(userId: string) {
    return userRoles.filter((userRole) => userRole.user_id === userId);
  }

  async function toggleRole(userId: string, role: AppRole, assigned: boolean) {
    if (!session) return;
    setBusyKey(`${userId}:${role}`);
    setError(null);
    setNotice(null);

    const result = assigned
      ? await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role)
      : await supabase.from("user_roles").insert({
          user_id: userId,
          role,
          assigned_by: session.user.id,
        });

    setBusyKey(null);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    setNotice(`${roleLabel(role)} ${assigned ? "removed from" : "assigned to"} staff account.`);
    await loadStaff();
  }

  async function toggleAccount(profile: Profile) {
    setBusyKey(`${profile.id}:active`);
    setError(null);
    setNotice(null);
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ is_active: !profile.is_active })
      .eq("id", profile.id);
    setBusyKey(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setNotice(
      `${profile.full_name || profile.email || "Staff account"} is now ${profile.is_active ? "inactive" : "active"}.`,
    );
    await loadStaff();
  }

  if (!isSuperAdmin) {
    return (
      <div className="workspace-page">
        <div className="workspace-page-heading">
          <div>
            <p className="workspace-eyebrow">MODULE 01 · ADMINISTRATION</p>
            <h1>Staff access</h1>
          </div>
        </div>
        <div className="app-access-card">
          <span className="app-loading-mark">
            <ShieldCheck size={23} />
          </span>
          <h1>Administrator access required.</h1>
          <p>Only a Super Administrator can view or manage staff access.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="workspace-page">
      <div className="workspace-page-heading">
        <div>
          <p className="workspace-eyebrow">MODULE 01 · ADMINISTRATION</p>
          <h1>Staff access</h1>
          <p>Manage clinic roles and account access for existing staff profiles.</p>
        </div>
        <span className="staff-access-count">
          <UserRound size={16} /> {profiles.length} staff profiles
        </span>
      </div>

      <div className="staff-security-note">
        <ShieldCheck size={18} />
        <p>
          Only a Super Administrator can change staff roles or access status. New accounts must
          first be provisioned by a trusted administrator in Supabase Auth.
        </p>
      </div>

      {error && (
        <p className="workspace-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="workspace-success" role="status">
          {notice}
        </p>
      )}

      <section className="staff-panel">
        <div className="staff-panel-toolbar">
          <div>
            <h2>Clinic staff</h2>
            <p>Assign only the access required for each person&apos;s role.</p>
          </div>
          <label className="staff-search">
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Search staff"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search staff…"
              value={search}
            />
          </label>
        </div>

        {loading ? (
          <div className="staff-empty">
            <LoaderCircle className="auth-spinner" size={20} /> Loading staff accounts…
          </div>
        ) : filteredProfiles.length === 0 ? (
          <div className="staff-empty">
            {profiles.length === 0
              ? "No staff profiles are available yet."
              : "No staff match that search."}
          </div>
        ) : (
          <div className="staff-list">
            {filteredProfiles.map((profile) => {
              const profileRoles = rolesFor(profile.id);
              const isSelf = profile.id === session?.user.id;
              return (
                <article className="staff-row" key={profile.id}>
                  <div className="staff-person">
                    <span className="staff-avatar">
                      {(profile.full_name || profile.email || "S").slice(0, 1).toUpperCase()}
                    </span>
                    <span className="staff-person-copy">
                      <strong>{profile.full_name || "Name not provided"}</strong>
                      <small>{profile.email || "No email on profile"}</small>
                      <small>{profile.department || "Department not set"}</small>
                    </span>
                  </div>
                  <div className="staff-roles">
                    {profileRoles.length ? (
                      profileRoles.map(({ role }) => (
                        <span className="staff-role-chip" key={role}>
                          {roleLabel(role)}
                          {!(isSelf && role === "super_admin") && (
                            <button
                              aria-label={`Remove ${roleLabel(role)} from ${profile.full_name || profile.email}`}
                              disabled={busyKey !== null}
                              onClick={() => toggleRole(profile.id, role, true)}
                              type="button"
                            >
                              {busyKey === `${profile.id}:${role}` ? (
                                <LoaderCircle size={12} />
                              ) : (
                                <X size={12} />
                              )}
                            </button>
                          )}
                        </span>
                      ))
                    ) : (
                      <span className="staff-pending">No role assigned</span>
                    )}
                  </div>
                  <div className="staff-row-actions">
                    <label className="staff-role-select-label" htmlFor={`role-${profile.id}`}>
                      Assign role
                    </label>
                    <select
                      aria-label={`Role to assign to ${profile.full_name || profile.email}`}
                      disabled={busyKey !== null}
                      id={`role-${profile.id}`}
                      onChange={(event) => {
                        const nextRole = availableRoles.find(
                          (candidate) => candidate.code === event.target.value,
                        )?.code;
                        if (nextRole && !profileRoles.some((entry) => entry.role === nextRole)) {
                          void toggleRole(profile.id, nextRole, false);
                        }
                      }}
                      value=""
                    >
                      <option value="" disabled>
                        Select role
                      </option>
                      {availableRoles.map((role) => (
                        <option
                          disabled={profileRoles.some((entry) => entry.role === role.code)}
                          key={role.code}
                          value={role.code}
                        >
                          {role.name}
                        </option>
                      ))}
                    </select>
                    <button
                      className={`staff-status-button${profile.is_active ? " staff-status-active" : " staff-status-inactive"}`}
                      disabled={busyKey !== null || (isSelf && profile.is_active)}
                      onClick={() => toggleAccount(profile)}
                      type="button"
                    >
                      {busyKey === `${profile.id}:active` ? (
                        <LoaderCircle size={13} />
                      ) : profile.is_active ? (
                        <>
                          <Check size={13} /> Active
                        </>
                      ) : (
                        <>
                          <X size={13} /> Inactive
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
