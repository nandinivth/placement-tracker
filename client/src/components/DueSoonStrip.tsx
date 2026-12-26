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
    <section aria-label="Due soon" className="rounded-xl border border-line bg-white">
      {error && <p role="alert" className="px-4 pt-3 text-sm text-danger">{error.message}</p>}
      {events.isPending ? <p className="p-4 text-sm text-muted">Loading deadlines…</p> : (
        <div className="grid divide-line max-lg:divide-y sm:grid-cols-2 lg:grid-cols-4 lg:divide-x">
          {groups.map(({ label, items }) => (
            <div key={label} className="p-3">
              <h2 className={`flex justify-between text-sm font-bold ${label === "Overdue" && items.length ? "text-danger" : ""}`}>
                {label}<span>{items.length}</span>
              </h2>
              <ul className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                {items.map((event) => (
                  <li key={event.id}>
                    <label className="flex cursor-pointer gap-2 text-sm">
                      <input type="checkbox" className="mt-1" checked={false} disabled={toggle.isPending}
                        onChange={() => toggle.mutate({ id: event.id, completed: true }, { onSuccess: () => setDone(event) })} />
                      <span className="min-w-0">
                        <span className="block font-medium break-words">{event.title}</span>
                        <span className="block text-muted">{event.companyName}, {formatWhen(event.scheduledAt)}</span>
                      </span>
                    </label>
                  </li>
                ))}
                {items.length === 0 && <li className="text-sm text-muted">Nothing here</li>}
              </ul>
            </div>
          ))}
        </div>
      )}
      {done && (
        <p role="status" className="border-t border-line px-4 py-2 text-sm">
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
