import { createFileRoute } from "@tanstack/react-router";
import { FlaskConical, ShieldAlert } from "lucide-react";

import type { Database } from "@/integrations/supabase/types";
import { LaboratoryWorklist } from "@/components/laboratory/laboratory-worklist";
import { useAppAccess } from "@/routes/app";

type AppRole = Database["public"]["Enums"]["app_role"];

const LABORATORY_VIEWER_ROLES: AppRole[] = [
  "super_admin",
  "medical_director",
  "doctor",
  "lab_technician",
];

export const Route = createFileRoute("/app/laboratory")({
  component: LaboratoryPage,
});

function LaboratoryPage() {
  const { roles } = useAppAccess();
  const canView = roles.some((role) => LABORATORY_VIEWER_ROLES.includes(role));

  return (
    <div className="workspace-page">
      <div className="workspace-page-heading">
        <div>
          <p className="workspace-eyebrow">LABORATORY</p>
          <h1>Laboratory management</h1>
          <p>Requests from clinicians, sample collection, results and approval in one queue.</p>
        </div>
        <span className="workspace-date">
          <FlaskConical size={18} aria-hidden="true" />
        </span>
      </div>

      {canView ? (
        <LaboratoryWorklist />
      ) : (
        <div className="clinical-empty" role="status">
          <ShieldAlert size={22} aria-hidden="true" />
          <strong>Your role does not include laboratory access.</strong>
          <span>Ask a clinic administrator if you need to work in the laboratory queue.</span>
        </div>
      )}
    </div>
  );
}
