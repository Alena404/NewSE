import { createFileRoute } from "@tanstack/react-router";

import { ReportsDashboard } from "@/components/reports/reports-dashboard";
import { useAppAccess } from "@/routes/app";

export const Route = createFileRoute("/app/reports")({
  component: ReportsPage,
});

const REPORT_ROLES = ["super_admin", "medical_director", "administrator"];

function ReportsPage() {
  const { roles } = useAppAccess();
  if (!roles.some((role) => REPORT_ROLES.includes(role))) {
    return (
      <p className="workspace-error" role="alert">
        Your role does not include clinic reports.
      </p>
    );
  }
  return <ReportsDashboard />;
}
