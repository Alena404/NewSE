import { createFileRoute } from "@tanstack/react-router";
import {
  Check,
  KeyRound,
  LoaderCircle,
  Search,
  ShieldCheck,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Database } from "@/integrations/supabase/types";

import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/lib/local-db/client";
import {
  createStaffAccount,
  generateTemporaryPassword,
  resetStaffPassword,
} from "@/lib/local-db/staff";
import { roleLabel, useAppAccess } from "@/routes/app";

type AppRole = Database["public"]["Enums"]["app_role"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type Role = Database["public"]["Tables"]["roles"]["Row"];
type UserRole = Database["public"]["Tables"]["user_roles"]["Row"];
type AuditRow = Database["public"]["Tables"]["audit_logs"]["Row"];

type NewStaffForm = {
  fullName: string;
  email: string;
  department: string;
  role: AppRole | "";
  password: string;
};

const EMPTY_STAFF_FORM: NewStaffForm = {
  fullName: "",
  email: "",
  department: "",
  role: "",
  password: "",
};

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
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newStaff, setNewStaff] = useState<NewStaffForm>(EMPTY_STAFF_FORM);
  const [createdCredentials, setCreatedCredentials] = useState<{
    email: string;
    password: string;
  } | null>(null);

  const [resetRequests, setResetRequests] = useState<AuditRow[]>([]);
  const [resetCompletions, setResetCompletions] = useState<AuditRow[]>([]);
  const [issuedReset, setIssuedReset] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);

  async function loadStaff() {
    setLoading(true);
    setError(null);
    const [
      profileResult,
      roleResult,
      availableRoleResult,
      requestResult,
      completionResult,
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase.from("user_roles").select("*"),
      supabase.from("roles").select("*").order("name"),
      supabase
        .from("audit_logs")
        .select("*")
        .eq("action", "password_reset_requested")
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("audit_logs")
        .select("*")
        .eq("action", "password_reset_completed")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    const failure =
      profileResult.error ??
      roleResult.error ??
      availableRoleResult.error ??
      requestResult.error ??
      completionResult.error;
    if (failure) {
      setError(failure.message);
      setLoading(false);
      return;
    }

    setProfiles(profileResult.data ?? []);
    setUserRoles(roleResult.data ?? []);
    setAvailableRoles(availableRoleResult.data ?? []);
    setResetRequests(requestResult.data ?? []);
    setResetCompletions(completionResult.data ?? []);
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
      [
        profile.full_name,
        profile.email,
        profile.department,
        profile.phone,
      ].some((value) => value?.toLowerCase().includes(normalized)),
    );
  }, [profiles, search]);

  const pendingResetRequests = useMemo(() => {
    const latestRequestByUser = new Map<string, AuditRow>();
    for (const request of resetRequests) {
      if (request.user_id && !latestRequestByUser.has(request.user_id)) {
        latestRequestByUser.set(request.user_id, request);
      }
    }
    return [...latestRequestByUser.values()].filter(
      (request) =>
        !resetCompletions.some(
          (completion) =>
            completion.record_id === request.user_id &&
            completion.created_at > request.created_at,
        ),
    );
  }, [resetRequests, resetCompletions]);

  async function issueTemporaryPassword(request: AuditRow) {
    if (!session || !request.user_id) return;
    setResettingUserId(request.user_id);
    setError(null);
    setNotice(null);
    try {
      const password = generateTemporaryPassword();
      const account = await resetStaffPassword({
        accountId: request.user_id,
        newPassword: password,
        actorId: session.user.id,
      });
      setIssuedReset({ email: account.email, password });
      await loadStaff();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The temporary password could not be issued.",
      );
    } finally {
      setResettingUserId(null);
    }
  }

  function rolesFor(userId: string) {
    return userRoles.filter((userRole) => userRole.user_id === userId);
  }

  function updateNewStaff<K extends keyof NewStaffForm>(
    field: K,
    value: NewStaffForm[K],
  ) {
    setNewStaff((current) => ({ ...current, [field]: value }));
  }

  async function handleCreateStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const role = newStaff.role;
    if (!session || !role) return;

    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const account = await createStaffAccount({
        fullName: newStaff.fullName,
        email: newStaff.email,
        department: newStaff.department,
        role,
        password: newStaff.password,
        createdBy: session.user.id,
      });
      setCreatedCredentials({
        email: account.email,
        password: newStaff.password,
      });
      setNewStaff(EMPTY_STAFF_FORM);
      setShowCreateForm(false);
      await loadStaff();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The staff account could not be created.",
      );
    } finally {
      setCreating(false);
    }
  }

  async function toggleRole(userId: string, role: AppRole, assigned: boolean) {
    if (!session) return;
    setBusyKey(`${userId}:${role}`);
    setError(null);
    setNotice(null);

    const result = assigned
      ? await supabase
          .from("user_roles")
          .delete()
          .eq("user_id", userId)
          .eq("role", role)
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
    setNotice(
      `${roleLabel(role)} ${assigned ? "removed from" : "assigned to"} staff account.`,
    );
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
          <p>
            Manage clinic roles and account access for existing staff profiles.
          </p>
        </div>
        <div className="staff-heading-actions">
          <span className="staff-access-count">
            <UserRound size={16} /> {profiles.length} staff profiles
          </span>
          <button
            className="app-button app-button-primary"
            onClick={() => setShowCreateForm((open) => !open)}
            type="button"
          >
            <UserPlus size={16} /> Add staff account
          </button>
        </div>
      </div>

      <div className="staff-security-note">
        <ShieldCheck size={18} />
        <p>
          Only a Super Administrator can add staff accounts, assign roles, or
          change access status. Accounts are stored in this browser, and
          passwords are kept only as hashes.
        </p>
      </div>

      {createdCredentials && (
        <section
          className="staff-credentials"
          role="status"
          aria-labelledby="staff-credentials-heading"
        >
          <div>
            <h2 id="staff-credentials-heading">Account created</h2>
            <p>
              Share these sign-in details with the staff member. The password is
              shown only once.
            </p>
          </div>
          <dl className="staff-credentials-list">
            <div>
              <dt>Work email</dt>
              <dd>{createdCredentials.email}</dd>
            </div>
            <div>
              <dt>Temporary password</dt>
              <dd>{createdCredentials.password}</dd>
            </div>
          </dl>
          <button
            className="app-button app-button-muted"
            onClick={() => setCreatedCredentials(null)}
            type="button"
          >
            Dismiss
          </button>
        </section>
      )}

      {issuedReset && (
        <section
          className="staff-credentials"
          role="status"
          aria-labelledby="issued-reset-heading"
        >
          <div>
            <h2 id="issued-reset-heading">Temporary password issued</h2>
            <p>
              Share it with the staff member through a secure channel. It is
              shown only once, and they should change it after signing in.
            </p>
          </div>
          <dl className="staff-credentials-list">
            <div>
              <dt>Work email</dt>
              <dd>{issuedReset.email}</dd>
            </div>
            <div>
              <dt>Temporary password</dt>
              <dd>{issuedReset.password}</dd>
            </div>
          </dl>
          <button
            className="app-button app-button-muted"
            onClick={() => setIssuedReset(null)}
            type="button"
          >
            Dismiss
          </button>
        </section>
      )}

      {pendingResetRequests.length > 0 && (
        <section className="staff-panel" aria-labelledby="reset-requests-heading">
          <div className="staff-panel-toolbar">
            <div>
              <h2 id="reset-requests-heading">Password reset requests</h2>
              <p>
                Staff who chose &quot;Forgot password?&quot; appear here until a
                temporary password is issued.
              </p>
            </div>
          </div>
          <div className="staff-list">
            {pendingResetRequests.map((request) => {
              const profile = profiles.find((item) => item.id === request.user_id);
              return (
                <article className="staff-row" key={request.id}>
                  <div className="staff-person">
                    <span className="staff-person-copy">
                      <strong>{profile?.full_name || "Staff account"}</strong>
                      <small>{profile?.email || "No email on profile"}</small>
                      <small>
                        Requested{" "}
                        {new Date(request.created_at).toLocaleString("en", {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "Africa/Douala",
                        })}
                      </small>
                    </span>
                  </div>
                  <div className="staff-row-actions">
                    <button
                      className="app-button app-button-primary"
                      disabled={resettingUserId !== null || busyKey !== null}
                      onClick={() => issueTemporaryPassword(request)}
                      type="button"
                    >
                      {resettingUserId === request.user_id ? (
                        <LoaderCircle className="auth-spinner" size={15} />
                      ) : (
                        <KeyRound size={15} />
                      )}
                      Issue temporary password
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {showCreateForm && (
        <section
          className="staff-create-panel"
          aria-labelledby="create-staff-heading"
        >
          <div>
            <h2 id="create-staff-heading">New staff account</h2>
            <p>
              Choose a role and a temporary password, then share the details
              securely.
            </p>
          </div>
          <form className="patient-form" onSubmit={handleCreateStaff}>
            <div className="patient-form-grid">
              <label>
                Full name
                <input
                  autoComplete="off"
                  onChange={(event) =>
                    updateNewStaff("fullName", event.target.value)
                  }
                  required
                  value={newStaff.fullName}
                />
              </label>
              <label>
                Work email
                <input
                  autoComplete="off"
                  onChange={(event) =>
                    updateNewStaff("email", event.target.value)
                  }
                  required
                  type="email"
                  value={newStaff.email}
                />
              </label>
              <label>
                Department
                <input
                  autoComplete="off"
                  onChange={(event) =>
                    updateNewStaff("department", event.target.value)
                  }
                  value={newStaff.department}
                />
              </label>
              <label>
                Role
                <select
                  onChange={(event) =>
                    updateNewStaff("role", event.target.value as AppRole)
                  }
                  required
                  value={newStaff.role}
                >
                  <option value="" disabled>
                    Select role
                  </option>
                  {availableRoles.map((role) => (
                    <option key={role.code} value={role.code}>
                      {role.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="patient-form-wide">
                <label htmlFor="new-staff-password">Temporary password</label>
                <div className="staff-password-row">
                  <input
                    autoComplete="new-password"
                    id="new-staff-password"
                    minLength={8}
                    onChange={(event) =>
                      updateNewStaff("password", event.target.value)
                    }
                    required
                    value={newStaff.password}
                  />
                  <button
                    className="app-button app-button-muted"
                    onClick={() =>
                      updateNewStaff("password", generateTemporaryPassword())
                    }
                    type="button"
                  >
                    <KeyRound size={15} /> Generate
                  </button>
                </div>
              </div>
            </div>
            <div className="patient-form-actions">
              <button
                className="app-button app-button-muted"
                onClick={() => setShowCreateForm(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="app-button app-button-primary"
                disabled={creating || !newStaff.role}
                type="submit"
              >
                {creating ? (
                  <LoaderCircle className="auth-spinner" size={16} />
                ) : (
                  <UserPlus size={16} />
                )}
                Create account
              </button>
            </div>
          </form>
        </section>
      )}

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
            <LoaderCircle className="auth-spinner" size={20} /> Loading staff
            accounts…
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
                      {(profile.full_name || profile.email || "S")
                        .slice(0, 1)
                        .toUpperCase()}
                    </span>
                    <span className="staff-person-copy">
                      <strong>
                        {profile.full_name || "Name not provided"}
                      </strong>
                      <small>{profile.email || "No email on profile"}</small>
                      <small>
                        {profile.department || "Department not set"}
                      </small>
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
                    <label
                      className="staff-role-select-label"
                      htmlFor={`role-${profile.id}`}
                    >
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
                        if (
                          nextRole &&
                          !profileRoles.some((entry) => entry.role === nextRole)
                        ) {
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
                          disabled={profileRoles.some(
                            (entry) => entry.role === role.code,
                          )}
                          key={role.code}
                          value={role.code}
                        >
                          {role.name}
                        </option>
                      ))}
                    </select>
                    <button
                      className={`staff-status-button${profile.is_active ? " staff-status-active" : " staff-status-inactive"}`}
                      disabled={
                        busyKey !== null || (isSelf && profile.is_active)
                      }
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
