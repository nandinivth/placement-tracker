import { Bell } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { formatWhen, useDueSoon } from "../lib/dueSoon";

export function NotificationBell() {
  const { data = [], error, isPending } = useDueSoon();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const now = Date.now();
  // The badge counts what needs attention today: overdue or due within 24 hours.
  const urgent = data.filter((e) => new Date(e.scheduledAt).getTime() <= now + 86_400_000).length;

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button type="button" aria-expanded={open} aria-label={`Deadline alerts, ${urgent} urgent`}
        onClick={() => setOpen(!open)} className="relative rounded-md p-2">
        <Bell size={20} />
        {urgent > 0 && (
          <span className="absolute top-0 right-0 min-w-4 rounded-full bg-danger px-1 text-xs leading-4 font-semibold text-white">{urgent}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-2 max-h-96 w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-line bg-white shadow-lg">
          {error && <p role="alert" className="p-3 text-sm text-danger">{error.message}</p>}
          {!error && data.length === 0 && (
            <p className="p-3 text-sm text-muted">{isPending ? "Loading…" : "No deadlines in the next 7 days."}</p>
          )}
          <ul className="divide-y divide-line">
            {data.map((event) => {
              const overdue = new Date(event.scheduledAt).getTime() <= now;
              return (
                <li key={event.id}>
                  <Link to={`/?open=${event.applicationId}`} onClick={() => setOpen(false)} className="block p-3 text-sm hover:bg-ground">
                    <span className="block font-semibold break-words">{event.title}</span>
                    <span className={`block ${overdue ? "text-danger" : "text-muted"}`}>
                      {overdue ? "Overdue: " : ""}{event.companyName}, {formatWhen(event.scheduledAt)}
                    </span>
                    <span className="block text-muted">{event.reminderSent ? "Reminder sent" : "Reminder not sent yet"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
