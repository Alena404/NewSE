import { LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";

import { recordLabResult, type LabRequestView } from "@/lib/local-db/laboratory";

type ResultFormState = {
  parameter: string;
  resultValue: string;
  unit: string;
  referenceRange: string;
  isAbnormal: boolean;
  comments: string;
};

const emptyResult: ResultFormState = {
  parameter: "",
  resultValue: "",
  unit: "",
  referenceRange: "",
  isAbnormal: false,
  comments: "",
};

type ResultEntryFormProps = {
  request: LabRequestView;
  onRecorded: () => void;
  onError: (message: string) => void;
};

export function ResultEntryForm({ request, onRecorded, onError }: ResultEntryFormProps) {
  const [form, setForm] = useState<ResultFormState>(emptyResult);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      await recordLabResult(request.id, {
        parameter: form.parameter,
        resultValue: form.resultValue,
        unit: form.unit,
        referenceRange: form.referenceRange,
        isAbnormal: form.isAbnormal,
        comments: form.comments,
      });
      setForm(emptyResult);
      onRecorded();
    } catch (error) {
      onError(error instanceof Error ? error.message : "The result could not be recorded.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="lab-result-form" onSubmit={handleSubmit}>
      <div className="lab-result-grid">
        <label>
          Parameter
          <input
            onChange={(event) => setForm({ ...form, parameter: event.target.value })}
            placeholder="e.g. Haemoglobin"
            required
            value={form.parameter}
          />
        </label>
        <label>
          Result
          <input
            onChange={(event) => setForm({ ...form, resultValue: event.target.value })}
            required
            value={form.resultValue}
          />
        </label>
        <label>
          Unit
          <input
            onChange={(event) => setForm({ ...form, unit: event.target.value })}
            placeholder="e.g. g/dL"
            value={form.unit}
          />
        </label>
        <label>
          Reference range
          <input
            onChange={(event) => setForm({ ...form, referenceRange: event.target.value })}
            placeholder="e.g. 12-16"
            value={form.referenceRange}
          />
        </label>
        <label className="lab-result-wide">
          Comments
          <input
            onChange={(event) => setForm({ ...form, comments: event.target.value })}
            value={form.comments}
          />
        </label>
        <label className="lab-result-check">
          <input
            checked={form.isAbnormal}
            onChange={(event) => setForm({ ...form, isAbnormal: event.target.checked })}
            type="checkbox"
          />
          Flag as abnormal
        </label>
      </div>
      <button className="app-button app-button-primary" disabled={saving} type="submit">
        {saving && <LoaderCircle className="spin" size={15} />}
        Add result for {request.patientName}
      </button>
    </form>
  );
}
