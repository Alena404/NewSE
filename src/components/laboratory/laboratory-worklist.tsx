import { FlaskConical, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

import {
  approveLabRequest,
  assignLabRequest,
  LAB_APPROVER_ROLES,
  LAB_STATUS_LABELS,
  LAB_TECHNICIAN_ROLES,
  loadLabRequests,
  submitLabRequest,
  type LabRequestStatus,
  type LabRequestView,
} from "@/lib/local-db/laboratory";
import { formatDateTime, formatLabel } from "@/lib/module-format";
import { useAppAccess } from "@/routes/app";
import { ResultEntryForm } from "./result-entry-form";

type StatusFilter = LabRequestStatus | "all";

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "requested", label: "Awaiting collection" },
  { value: "in_progress", label: "In progress" },
  { value: "awaiting_approval", label: "Awaiting approval" },
  { value: "completed", label: "Completed" },
];

export function LaboratoryWorklist() {
  const { roles, profile } = useAppAccess();
  const canCollect = roles.some((role) => LAB_TECHNICIAN_ROLES.includes(role));
  const canApprove = roles.some((role) => LAB_APPROVER_ROLES.includes(role));

  const [requests, setRequests] = useState<LabRequestView[] | null>(null);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [revision, setRevision] = useState(0);
  const [openEntryId, setOpenEntryId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadLabRequests().then((data) => {
      if (active) setRequests(data);
    });
    return () => {
      active = false;
    };
  }, [revision]);

  async function runAction(requestId: string, action: () => Promise<void>, success: string) {
    setBusyId(requestId);
    setError(null);
    setMessage(null);
    try {
      await action();
      setMessage(success);
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The action could not be completed.");
    } finally {
      setBusyId(null);
    }
  }

  const visible = (requests ?? []).filter((request) => filter === "all" || request.status === filter);

  return (
    <section className="clinical-panel lab-worklist" aria-labelledby="lab-worklist-heading">
      <div className="clinical-section-heading">
        <div>
          <h2 id="lab-worklist-heading">Laboratory worklist</h2>
          <p>Collect samples, record results, and approve them before they reach the chart.</p>
        </div>
      </div>

      <div className="module-tabs" role="tablist" aria-label="Filter by status">
        {STATUS_FILTERS.map((item) => (
          <button
            aria-selected={filter === item.value}
            className={`module-tab${filter === item.value ? " module-tab-active" : ""}`}
            key={item.value}
            onClick={() => setFilter(item.value)}
            role="tab"
            type="button"
          >
            {item.label}
            <span>
              {(requests ?? []).filter((request) => item.value === "all" || request.status === item.value).length}
            </span>
          </button>
        ))}
      </div>

      {error && (
        <p className="workspace-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="workspace-success" role="status">
          {message}
        </p>
      )}

      {requests === null ? (
        <p className="clinical-history-empty">
          <LoaderCircle className="spin" size={15} aria-hidden="true" /> Loading requests…
        </p>
      ) : visible.length === 0 ? (
        <div className="clinical-empty">
          <FlaskConical size={22} aria-hidden="true" />
          <strong>No laboratory requests here.</strong>
          <span>Requests from clinicians appear as soon as they are submitted.</span>
        </div>
      ) : (
        <ul className="lab-request-list">
          {visible.map((request) => {
            const mine = request.assignedToId !== null && request.assignedToId === profile.id;
            const busy = busyId === request.id;
            return (
              <li className="lab-request" key={request.id}>
                <div className="lab-request-header">
                  <div>
                    <strong>{request.testName}</strong>
                    <span>
                      {request.patientName} · {request.patientNumber}
                    </span>
                  </div>
                  <div className="lab-request-badges">
                    <span className={`lab-status lab-status-${request.status}`}>
                      {LAB_STATUS_LABELS[request.status]}
                    </span>
                    <span className={`clinical-priority clinical-priority-${request.priority}`}>
                      {formatLabel(request.priority)}
                    </span>
                  </div>
                </div>
                <p className="lab-request-meta">
                  Requested by {request.requestedBy} · {formatDateTime(request.requestedAt)}
                  {request.assignedTo ? ` · Collected by ${request.assignedTo}` : ""}
                </p>
                {request.clinicalNotes && <p className="lab-request-notes">{request.clinicalNotes}</p>}

                {request.results.length > 0 && (
                  <table className="lab-results-table">
                    <caption className="sr-only">Results for {request.testName}</caption>
                    <thead>
                      <tr>
                        <th scope="col">Parameter</th>
                        <th scope="col">Result</th>
                        <th scope="col">Reference</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {request.results.map((result) => (
                        <tr key={result.id}>
                          <td>{result.parameter}</td>
                          <td className={result.isAbnormal ? "lab-value-abnormal" : undefined}>
                            {result.resultValue}
                            {result.unit ? ` ${result.unit}` : ""}
                            {result.isAbnormal ? " (abnormal)" : ""}
                          </td>
                          <td>{result.referenceRange ?? "—"}</td>
                          <td>{formatLabel(result.status)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                <div className="lab-request-actions">
                  {request.status === "requested" && canCollect && (
                    <button
                      className="app-button app-button-primary"
                      disabled={busy}
                      onClick={() =>
                        void runAction(request.id, () => assignLabRequest(request.id), "Sample collected and assigned to you.")
                      }
                      type="button"
                    >
                      {busy && <LoaderCircle className="spin" size={15} />}
                      Collect sample
                    </button>
                  )}
                  {request.status === "in_progress" && canCollect && mine && (
                    <>
                      <button
                        className="app-button app-button-secondary"
                        onClick={() => setOpenEntryId(openEntryId === request.id ? null : request.id)}
                        type="button"
                      >
                        {openEntryId === request.id ? "Hide result form" : "Enter results"}
                      </button>
                      <button
                        className="app-button app-button-primary"
                        disabled={busy}
                        onClick={() =>
                          void runAction(request.id, () => submitLabRequest(request.id), "Results submitted for approval.")
                        }
                        type="button"
                      >
                        Submit for approval
                      </button>
                    </>
                  )}
                  {request.status === "awaiting_approval" && canApprove && (
                    <button
                      className="app-button app-button-primary"
                      disabled={busy}
                      onClick={() =>
                        void runAction(request.id, () => approveLabRequest(request.id), "Results approved and released.")
                      }
                      type="button"
                    >
                      {busy && <LoaderCircle className="spin" size={15} />}
                      Approve results
                    </button>
                  )}
                </div>

                {openEntryId === request.id && request.status === "in_progress" && mine && (
                  <ResultEntryForm
                    onError={setError}
                    onRecorded={() => {
                      setMessage("Result added.");
                      setRevision((value) => value + 1);
                    }}
                    request={request}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
