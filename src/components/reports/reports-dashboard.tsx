import { Download } from "lucide-react";
import { useEffect, useState } from "react";

import {
  loadClinicReport,
  reportToCsv,
  type ClinicReport,
  type ReportRange,
} from "@/lib/reports";

const numberFormat = new Intl.NumberFormat("en");

function clinicDay(date: Date): string {
  return date.toLocaleDateString("en-CA");
}

function defaultRange(): ReportRange {
  const today = new Date();
  return {
    from: clinicDay(new Date(today.getFullYear(), today.getMonth(), 1)),
    to: clinicDay(today),
  };
}

export function ReportsDashboard() {
  const [range, setRange] = useState<ReportRange>(defaultRange);
  const [report, setReport] = useState<ClinicReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const rangeIsValid = range.from <= range.to;

  useEffect(() => {
    if (!rangeIsValid) return;
    let active = true;
    setLoading(true);
    setError(null);
    loadClinicReport(range)
      .then((result) => {
        if (active) setReport(result);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "The report could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, rangeIsValid]);

  function updateRange(field: keyof ReportRange, value: string) {
    setRange((current) => ({ ...current, [field]: value }));
  }

  function exportCsv() {
    if (!report) return;
    const blob = new Blob([reportToCsv(report)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `clinic-report-${range.from}-to-${range.to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="workspace-page">
      <div className="workspace-page-heading">
        <div>
          <p className="workspace-eyebrow">CLINIC REPORTS</p>
          <h1>Activity for the selected period.</h1>
          <p>Figures are counted from the records in this clinic workspace.</p>
        </div>
        <button className="app-button app-button-secondary" disabled={!report} onClick={exportCsv} type="button">
          <Download size={16} aria-hidden="true" /> Export CSV
        </button>
      </div>

      <form className="reports-filters" onSubmit={(event) => event.preventDefault()}>
        <label>
          <span>From</span>
          <input
            className="app-input"
            max={range.to}
            onChange={(event) => updateRange("from", event.target.value)}
            type="date"
            value={range.from}
          />
        </label>
        <label>
          <span>To</span>
          <input
            className="app-input"
            min={range.from}
            onChange={(event) => updateRange("to", event.target.value)}
            type="date"
            value={range.to}
          />
        </label>
      </form>

      {!rangeIsValid && (
        <p className="workspace-error" role="alert">
          The start date must be on or before the end date.
        </p>
      )}
      {error && (
        <p className="workspace-error" role="alert">
          {error}
        </p>
      )}
      <p aria-live="polite" className="reports-status">
        {loading && rangeIsValid ? "Loading report…" : report ? `Showing ${range.from} to ${range.to}.` : ""}
      </p>

      {report && (
        <>
          <section className="workspace-stat-grid" aria-label="Period totals">
            <article className="workspace-stat-card">
              <span className="workspace-stat-label">Patients registered</span>
              <strong>{numberFormat.format(report.patientsRegistered)}</strong>
            </article>
            <article className="workspace-stat-card">
              <span className="workspace-stat-label">Consultations</span>
              <strong>{numberFormat.format(report.consultations)}</strong>
            </article>
            <article className="workspace-stat-card">
              <span className="workspace-stat-label">Laboratory requests</span>
              <strong>{numberFormat.format(report.labRequests)}</strong>
            </article>
            <article className="workspace-stat-card">
              <span className="workspace-stat-label">Prescriptions issued</span>
              <strong>{numberFormat.format(report.prescriptions)}</strong>
            </article>
            <article className="workspace-stat-card">
              <span className="workspace-stat-label">Queue visits</span>
              <strong>{numberFormat.format(report.queueVisits)}</strong>
            </article>
            <article className="workspace-stat-card">
              <span className="workspace-stat-label">Medicines below reorder level</span>
              <strong>{numberFormat.format(report.lowStock.length)}</strong>
            </article>
          </section>

          <div className="reports-tables">
            <section aria-labelledby="reports-by-day">
              <h2 id="reports-by-day">Consultations by day</h2>
              <ReportTable
                empty="No consultations in this period."
                headers={["Day", "Consultations"]}
                rows={report.consultationsByDay.map((item) => [item.day, numberFormat.format(item.count)])}
              />
            </section>

            <section aria-labelledby="reports-by-test">
              <h2 id="reports-by-test">Laboratory requests by test</h2>
              <ReportTable
                empty="No laboratory requests in this period."
                headers={["Test", "Requests"]}
                rows={report.labRequestsByTest.map((item) => [item.testName, numberFormat.format(item.count)])}
              />
            </section>

            <section aria-labelledby="reports-low-stock">
              <h2 id="reports-low-stock">Low stock</h2>
              <ReportTable
                empty="Every active medicine is at or above its reorder level."
                headers={["Medicine", "On hand (base units)", "Reorder level"]}
                rows={report.lowStock.map((item) => [
                  item.medicineName,
                  numberFormat.format(item.onHand),
                  numberFormat.format(item.reorderLevel),
                ])}
              />
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function ReportTable({
  headers,
  rows,
  empty,
}: {
  headers: string[];
  rows: string[][];
  empty: string;
}) {
  if (rows.length === 0) return <p className="reports-empty">{empty}</p>;
  return (
    <table className="reports-table">
      <thead>
        <tr>
          {headers.map((header) => (
            <th key={header} scope="col">
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((cells, rowIndex) => (
          <tr key={`${cells[0]}-${rowIndex}`}>
            {cells.map((cell, cellIndex) => (
              <td key={`${cell}-${cellIndex}`}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
