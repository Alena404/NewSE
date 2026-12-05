import { Printer } from "lucide-react";
import { toDataURL } from "qrcode";
import { useState } from "react";

type CardPatient = {
  patient_number: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  blood_group: string | null;
};

const htmlEscapes: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => htmlEscapes[char] ?? char);
}

function patientCardMarkup(patient: CardPatient, qrCodeDataUrl: string) {
  const number = escapeHtml(patient.patient_number);
  const name = escapeHtml(`${patient.last_name}, ${patient.first_name}`);
  const birth = escapeHtml(
    new Date(`${patient.date_of_birth}T00:00:00`).toLocaleDateString("en", {
      dateStyle: "medium",
    }),
  );
  const bloodGroup = escapeHtml(patient.blood_group ?? "Not recorded");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Patient card ${number}</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 24px; color: #111; }
  .card { width: 86mm; border: 1.5px solid #1f2937; border-radius: 8px; padding: 14px; display: flex; gap: 14px; align-items: center; }
  .card img { width: 96px; height: 96px; }
  .clinic { font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; color: #4b5563; }
  .name { font-size: 16px; font-weight: 700; margin: 4px 0; }
  .number { font-family: ui-monospace, monospace; font-size: 13px; }
  .meta { font-size: 11px; color: #374151; margin-top: 6px; }
</style>
</head>
<body>
  <div class="card">
    <img src="${qrCodeDataUrl}" alt="QR code for patient number ${number}">
    <div>
      <div class="clinic">Santé Plus Polyclinic, Bamenda</div>
      <div class="name">${name}</div>
      <div class="number">${number}</div>
      <div class="meta">Date of birth: ${birth} · Blood group: ${bloodGroup}</div>
    </div>
  </div>
  <script>window.addEventListener("load", function () { window.print(); });</script>
</body>
</html>`;
}

export function PatientCardButton({
  patient,
  onError,
}: {
  patient: CardPatient;
  onError: (message: string) => void;
}) {
  const [printing, setPrinting] = useState(false);

  async function printCard() {
    // The window opens synchronously in the click handler so browsers do not block it as a popup.
    const printWindow = window.open("", "_blank", "width=520,height=320");
    if (!printWindow) {
      onError("Allow pop-ups for this site to print the patient card.");
      return;
    }
    setPrinting(true);
    try {
      const qrCodeDataUrl = await toDataURL(patient.patient_number, {
        margin: 1,
        width: 192,
      });
      printWindow.document.write(patientCardMarkup(patient, qrCodeDataUrl));
      printWindow.document.close();
    } catch {
      printWindow.close();
      onError("The patient card could not be generated. Try again.");
    } finally {
      setPrinting(false);
    }
  }

  return (
    <button
      className="app-button app-button-muted"
      disabled={printing}
      onClick={printCard}
      type="button"
    >
      <Printer size={15} /> Print card
    </button>
  );
}
