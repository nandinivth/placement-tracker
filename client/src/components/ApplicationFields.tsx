import { JOB_TYPES, PRIORITIES, STAGES, WORK_MODES } from "@tracker/shared";
import { useState } from "react";
import type { Application } from "../lib/types";

export function Select({ label, name, options, defaultValue }: {
  label: string; name: string; options: readonly string[]; defaultValue?: string;
}) {
  return (
    <label className="label">
      {label}
      <select name={name} defaultValue={defaultValue} className="field">
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );
}

export function ApplicationFields({ value, full }: { value?: Application; full?: boolean }) {
  const [jobType, setJobType] = useState<string>(value?.jobType ?? "Full-Time");
  const text = (name: keyof Application, label: string, extra: object = {}) => (
    <label className="label">
      {label}
      <input name={name} defaultValue={value?.[name] ?? ""} className="field" maxLength={160} {...extra} />
    </label>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {text("companyName", "Company", { required: true })}
      {text("roleTitle", "Role", { required: true })}
      <label className="label">
        Job type
        <select name="jobType" value={jobType} onChange={(e) => setJobType(e.target.value)} className="field">
          {JOB_TYPES.map((o) => <option key={o}>{o}</option>)}
        </select>
      </label>
      {text("ctcOrStipend", jobType === "Internship" ? "Stipend (₹ per month)" : "CTC (LPA)", { type: "number", min: 0, step: "0.01" })}
      <Select label="Work mode" name="workMode" options={WORK_MODES} defaultValue={value?.workMode} />
      <Select label="Priority" name="priority" options={PRIORITIES} defaultValue={value?.priority ?? "Medium"} />
      <Select label="Stage" name="stage" options={STAGES} defaultValue={value?.stage} />
      {text("location", "Location")}
      {text("sourcePortal", "Source portal", { maxLength: 80 })}
      {text("applyUrl", "Apply link", { type: "url", maxLength: 2000, pattern: "https?://.+" })}
      {full && (
        <label className="label sm:col-span-2">
          Notes
          <textarea name="notes" rows={4} maxLength={5000} defaultValue={value?.notes ?? ""} className="field" />
        </label>
      )}
    </div>
  );
}

export function readApplicationForm(form: HTMLFormElement) {
  const v = Object.fromEntries(new FormData(form)) as Record<string, string>;
  const optional = (s: string | undefined) => s?.trim() || null;
  return {
    stage: v.stage as Application["stage"],
    fields: {
      companyName: v.companyName,
      roleTitle: v.roleTitle,
      jobType: v.jobType,
      workMode: v.workMode,
      priority: v.priority,
      ctcOrStipend: v.ctcOrStipend ? Number(v.ctcOrStipend) : null,
      location: optional(v.location),
      sourcePortal: optional(v.sourcePortal),
      applyUrl: optional(v.applyUrl),
      ...("notes" in v && { notes: optional(v.notes) }),
    },
  };
}
