import { FlaskConical, LoaderCircle } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import {
  createLabRequest,
  LAB_STATUS_LABELS,
  LAB_TEST_CATALOG,
  loadLabRequests,
  type LabRequestView,
} from "@/lib/local-db/laboratory";
import { formatDateTime, formatLabel } from "@/lib/module-format";

type ClinicalLaboratorySectionProps = {
  patientId: string;
  visitId: string;
  consultationId: string | null;
  canRequest: boolean;
};

type RequestForm = {
  testCode: string;
  priority: "normal" | "urgent" | "emergency";
  clinicalNotes: string;
};

const emptyRequest: RequestForm = {
  testCode: LAB_TEST_CATALOG[0].code,
  priority: "normal",
  clinicalNotes: "",
};

export function ClinicalLaboratorySection({
  patientId,
  visitId,
  consultationId,
  canRequest,
}: ClinicalLaboratorySectionProps) {
  const [requests, setRequests] = useState<LabRequestView[] | null>(null);
  const [form, setForm] = useState<RequestForm>(emptyRequest);
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadLabRequests(patientId).then((data) => {
      if (active) setRequests(data);
    });
    return () => {
      active = false;
    };
  }, [patientId, revision]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const test = LAB_TEST_CATALOG.find((item) => item.code === form.testCode);
    if (!test) return;
    setSaving(true);
    setError(null);
    try {
      await createLabRequest({
        patientId,
        visitId,
        consultationId,
        testCode: test.code,
        testName: test.name,
        priority: form.priority,
        clinicalNotes: form.clinicalNotes,
      });
      setForm(emptyRequest);
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The request could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="clinical-panel" aria-labelledby="clinical-lab-heading">
      <div className="clinical-section-heading">
        <div>
          <h2 id="clinical-lab-heading">Laboratory</h2>
          <p>Request tests for this visit and review approved results.</p>
        </div>
      </div>

      {canRequest ? (
        <form className="clinical-diagnosis-form lab-request-form" onSubmit={handleSubmit}>
          <label>
            Test
            <select
              onChange={(event) => setForm({ ...form, testCode: event.target.value })}
              value={form.testCode}
            >
              {LAB_TEST_CATALOG.map((test) => (
                <option key={test.code} value={test.code}>
                  {test.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select
              onChange={(event) =>
                setForm({ ...form, priority: event.target.value as RequestForm["priority"] })
              }
              value={form.priority}
            >
              <option value="normal">Normal</option>
              <option value="urgent">Urgent</option>
              <option value="emergency">Emergency</option>
            </select>
          </label>
          <label className="clinical-field-wide">
            Clinical question
            <input
              onChange={(event) => setForm({ ...form, clinicalNotes: event.target.value })}
              value={form.clinicalNotes}
            />
          </label>
          {error && (
            <p className="workspace-error" role="alert">
              {error}
            </p>
          )}
          <button className="app-button app-button-primary" disabled={saving} type="submit">
            {saving && <LoaderCircle className="spin" size={15} />}
            Request test
          </button>
        </form>
      ) : (
        <p className="clinical-readonly-note">Your role can view but not request laboratory tests.</p>
      )}

      <div className="clinical-history">
        <h3>Requests for this patient</h3>
        {requests === null ? (
          <p className="clinical-history-empty">Loading…</p>
        ) : requests.length === 0 ? (
          <p className="clinical-history-empty">No laboratory requests yet.</p>
        ) : (
          <ul className="lab-patient-list">
            {requests.map((request) => (
              <li className="lab-patient-item" key={request.id}>
                <div>
                  <strong>{request.testName}</strong>
                  <span className={`lab-status lab-status-${request.status}`}>
                    {LAB_STATUS_LABELS[request.status]}
                  </span>
                </div>
                <time dateTime={request.requestedAt}>{formatDateTime(request.requestedAt)}</time>
                {request.results
                  .filter((result) => result.status === "approved")
                  .map((result) => (
                    <p className="lab-approved-result" key={result.id}>
                      <FlaskConical size={14} aria-hidden="true" /> {result.parameter}:{" "}
                      <strong className={result.isAbnormal ? "lab-value-abnormal" : undefined}>
                        {result.resultValue}
                        {result.unit ? ` ${result.unit}` : ""}
                      </strong>
                      {result.referenceRange ? ` (ref ${result.referenceRange})` : ""}
                      {result.isAbnormal ? ` · ${formatLabel("abnormal")}` : ""}
                    </p>
                  ))}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
