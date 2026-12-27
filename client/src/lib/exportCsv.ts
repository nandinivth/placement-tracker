import type { Application } from "./types";

// Quote every value. A leading ' stops spreadsheet apps running text as a formula.
function cell(value: string | number | null): string {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function downloadApplications(apps: Application[]) {
  const header = ["Company", "Role", "Job type", "CTC (LPA) or monthly stipend", "Location", "Work mode", "Source", "Stage", "Priority", "Applied date", "Apply link", "Notes"];
  const rows = apps.map((a) => [
    a.companyName, a.roleTitle, a.jobType, a.ctcOrStipend, a.location, a.workMode,
    a.sourcePortal, a.stage, a.priority, a.appliedDate, a.applyUrl, a.notes,
  ]);
  const csv = [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");

  // The first character (a byte order mark) makes Excel read ₹ and other symbols correctly.
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "applications.csv";
  link.click();
  URL.revokeObjectURL(url);
}