import { useState, type FormEvent, type ReactNode } from "react";

export interface AuthField { name: string; label: string; type: string; autoComplete: string; minLength?: number }

export function AuthForm({ title, submitLabel, fields, onSubmit, footer }: {
  title: string;
  submitLabel: string;
  fields: AuthField[];
  onSubmit: (values: Record<string, string>) => Promise<void>;
  footer: ReactNode;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError("");
    try {
      await onSubmit(values);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border border-line bg-white p-6">
        <h1 className="text-2xl font-bold">{title}</h1>
        {fields.map(({ label, ...input }) => (
          <label key={input.name} className="label">
            {label}
            <input {...input} required className="field" />
          </label>
        ))}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : submitLabel}</button>
        <p className="text-sm text-muted">{footer}</p>
      </form>
    </main>
  );
}
