import { useState } from "react";
import { formatWhen, useDueSoon, useToggleComplete } from "../lib/dueSoon";
import type { DueEvent } from "../lib/types";

const HOUR = 3_600_000;
// Upper limit of each group, in hours from now. Groups do not overlap.
const GROUPS = [
  { label: "Overdue", until: 0 },
  { label: "Next 24h", until: 24 },
  { label: "Next 72h", until: 72 },
  { label: "Next 7d", until: 168 },
];

export function DueSoonStrip() {
  const events = useDueSoon();
  const toggle = useToggleComplete();
  const [done, setDone] = useState<DueEvent | null>(null);
  const now = Date.now();

  const groups = GROUPS.map(({ label, until }, i) => ({
    label,
    items: (events.data ?? []).filter((event) => {
      const hours = (new Date(event.scheduledAt).getTime() - now) / HOUR;
      return hours <= until && (i === 0 || hours > GROUPS[i - 1].until);
    }),
  }));
  const error = events.error ?? toggle.error;

  return (
    <section aria-label="Due soon" className="rise rounded-2xl border border-line bg-white p-5" style={{ animationDelay: "460ms" }}>
      <h3 className="text-lg font-bold">Coming up</h3>
      <p className="mb-3 text-sm text-muted">Tick a box when it is done</p>
      {error && <p role="alert" className="text-sm text-danger">{error.message}</p>}
      {events.isPending && <p className="text-sm text-muted">Loading deadlines…</p>}
      {events.data?.length === 0 && <p className="text-sm text-muted">Nothing due in the next 7 days.</p>}
      <div className="max-h-80 overflow-y-auto">
        {groups.filter((g) => g.items.length).map(({ label, items }) => (
          <div key={label}>
            <h4 className={`mt-2 text-sm font-bold ${label === "Overdue" ? "text-danger" : "text-muted"}`}>{label} ({items.length})</h4>
            <ul className="divide-y divide-line">
              {items.map((event) => {
                const when = new Date(event.scheduledAt);
                return (
                  <li key={event.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg py-2 transition-colors hover:bg-ground">
                      <span className="w-12 shrink-0 text-center leading-tight">
                        <span className="block text-xl font-bold">{when.getDate()}</span>
                        <span className="block text-xs text-muted">{when.toLocaleDateString("en-IN", { month: "short" })}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold break-words">{event.title}</span>
                        <span className="block text-sm text-muted">{event.companyName}, {formatWhen(event.scheduledAt)}</span>
                      </span>
                      <input type="checkbox" className="mr-2 size-4 accent-[#B51A2B]" checked={false} disabled={toggle.isPending}
                        onChange={() => toggle.mutate({ id: event.id, completed: true }, { onSuccess: () => setDone(event) })} />
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {done && (
        <p role="status" className="mt-2 border-t border-line pt-2 text-sm">
          Marked “{done.title}” complete.{" "}
          <button className="font-semibold text-accent" disabled={toggle.isPending}
            onClick={() => toggle.mutate({ id: done.id, completed: false }, { onSuccess: () => setDone(null) })}>
            Undo
          </button>
        </p>
      )}
    </section>
  );
}
