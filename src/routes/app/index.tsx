import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, ClipboardPlus, UserPlus, Users } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/app/")({
  component: DashboardPage,
});

function DashboardPage() {
  const { session } = useAuth();
  const [counts, setCounts] = useState<{
    patients: number;
    appointments: number;
    waiting: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let active = true;
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString();
    const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).toISOString();

    void Promise.all([
      supabase.from("patients").select("id", { count: "exact", head: true }).eq("is_active", true),
      supabase
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .gte("scheduled_at", start)
        .lt("scheduled_at", end),
      supabase
        .from("queue_entries")
        .select("id", { count: "exact", head: true })
        .eq("queue_date", new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Douala" }))
        .in("status", ["waiting", "in_triage", "awaiting_consultation", "in_consultation"]),
    ]).then(([patients, appointments, queue]) => {
      if (!active) return;
      const failure = patients.error ?? appointments.error ?? queue.error;
      if (failure) {
        setError(failure.message);
        return;
      }
      setCounts({
        patients: patients.count ?? 0,
        appointments: appointments.count ?? 0,
        waiting: queue.count ?? 0,
      });
    });

    return () => {
      active = false;
    };
  }, [session]);

  return (
    <div className="workspace-page">
      <div className="workspace-page-heading">
        <div>
          <p className="workspace-eyebrow">YOUR CLINIC, IN SYNC</p>
          <h1>A good day starts here.</h1>
          <p>Here&apos;s a quick look at the clinic today.</p>
        </div>
        <span className="workspace-date">
          {new Intl.DateTimeFormat("en", {
            weekday: "long",
            month: "long",
            day: "numeric",
            timeZone: "Africa/Douala",
          }).format(new Date())}
        </span>
      </div>

      {error && (
        <p className="workspace-error" role="alert">
          Couldn&apos;t load dashboard totals: {error}
        </p>
      )}

      <section className="workspace-stat-grid" aria-label="Clinic overview">
        <article className="workspace-stat-card">
          <span className="workspace-stat-icon stat-mint">
            <Users size={19} />
          </span>
          <span className="workspace-stat-label">Active patients</span>
          <strong>{counts?.patients ?? "—"}</strong>
          <span className="workspace-stat-note">registered in the clinic</span>
        </article>
        <article className="workspace-stat-card">
          <span className="workspace-stat-icon stat-blue">
            <CalendarDays size={19} />
          </span>
          <span className="workspace-stat-label">Appointments today</span>
          <strong>{counts?.appointments ?? "—"}</strong>
          <span className="workspace-stat-note">scheduled for today</span>
        </article>
        <article className="workspace-stat-card">
          <span className="workspace-stat-icon stat-peach">
            <ClipboardPlus size={19} />
          </span>
          <span className="workspace-stat-label">Active queue</span>
          <strong>{counts?.waiting ?? "—"}</strong>
          <span className="workspace-stat-note">visits in progress today</span>
        </article>
      </section>

      <section className="workspace-quick-section">
        <div className="workspace-section-heading">
          <div>
            <h2>Quick actions</h2>
            <p>Pick up where your team needs you.</p>
          </div>
        </div>
        <div className="workspace-quick-grid">
          <Link className="workspace-quick-card" to="/app/patients">
            <span className="workspace-quick-icon stat-mint">
              <UserPlus size={20} />
            </span>
            <span>
              <strong>Register a patient</strong>
              <small>Add a new patient to the clinic records.</small>
            </span>
            <ArrowRight size={17} />
          </Link>
          <Link className="workspace-quick-card" to="/app/appointments">
            <span className="workspace-quick-icon stat-blue">
              <CalendarDays size={20} />
            </span>
            <span>
              <strong>Manage today&apos;s flow</strong>
              <small>Review appointments and the queue.</small>
            </span>
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      <section className="workspace-welcome">
        <span className="workspace-welcome-icon">
          <ClipboardPlus size={21} />
        </span>
        <div>
          <strong>Good care moves together.</strong>
          <p>Patient records, appointments, and the clinic queue are ready in one workspace.</p>
        </div>
      </section>
    </div>
  );
}
