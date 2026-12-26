import { useState, type FormEvent, type ReactNode } from "react";
import { AuthArt } from "./AuthArt";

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
    <main className="grid min-h-dvh place-items-center bg-[#e9e7ea] p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl bg-[#242F49] shadow-2xl md:min-h-[36rem] md:grid-cols-2">
        <AuthArt />
        <form onSubmit={submit} className="flex flex-col justify-center gap-4 p-8 text-white sm:p-12 [&_:focus-visible]:outline-[#FFA586]">
          <p className="text-sm font-semibold text-[#FFA586]">Placement Tracker</p>
          <h1 className="text-3xl font-bold">{title}</h1>
          {fields.map(({ label, ...input }) => (
            <label key={input.name} className="block text-sm font-semibold text-slate-200">
              {label}
              <input {...input} required className="mt-1 block w-full rounded-full border border-white/30 bg-[#161E2F]/50 px-4 py-2 text-white" />
            </label>
          ))}
          {error && <p role="alert" className="text-sm text-[#FFA586]">{error}</p>}
          <button disabled={busy} className="mt-2 self-start rounded-full bg-linear-to-r from-[#FFA586] to-[#FFD2BF] px-10 py-2.5 font-bold text-[#161E2F]">
            {busy ? "Please wait…" : submitLabel}
          </button>
          <p className="text-sm text-slate-300 [&_a]:text-[#FFA586] [&_a]:underline">{footer}</p>
        </form>
      </div>
    </main>
  );
}
