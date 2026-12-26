import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EVENT_TYPES, type Stage } from "@tracker/shared";
import { ExternalLink, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import type { Application, TrackerEvent } from "../lib/types";
import { ApplicationFields, readApplicationForm, Select } from "./ApplicationFields";
import { Modal } from "./Modal";

const LEAD_TIMES = [24, 6, 1];

export function ApplicationDrawer({ application, endPosition, onClose }: {
  application: Application; endPosition: (stage: Stage) => number; onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [dirty, setDirty] = useState(false);
  const [lead, setLead] = useState(24);
  const base = `/applications/${application.id}`;
  const eventsKey = ["events", application.id];

  const events = useQuery({
    queryKey: eventsKey,
    queryFn: async () => (await api<{ events: TrackerEvent[] }>(`${base}/events`)).events,
  });
  const refreshBoard = () => queryClient.invalidateQueries({ queryKey: ["applications"] });
  const refreshEvents = () => queryClient.invalidateQueries({ queryKey: eventsKey });

  const save = useMutation({
    mutationFn: async ({ stage, fields }: ReturnType<typeof readApplicationForm>) => {
      await api(base, "PATCH", fields);
      if (stage !== application.stage) {
        await api(`${base}/move`, "PATCH", { stage, position_index: endPosition(stage) });
      }
    },
    onSuccess: () => setDirty(false),
    onSettled: refreshBoard,
  });
  const remove = useMutation({
    mutationFn: () => api(base, "DELETE"),
    onSuccess: () => { onClose(); return refreshBoard(); },
  });
  const addEvent = useMutation({ mutationFn: (body: object) => api(`${base}/events`, "POST", body), onSuccess: refreshEvents });
  const changeEvent = useMutation({
    mutationFn: ({ id, ...body }: { id: string; completed?: boolean; reminderOffsetHours?: number }) =>
      api(`/events/${id}`, "PATCH", body),
    onSuccess: refreshEvents,
  });
  const removeEvent = useMutation({ mutationFn: (id: string) => api(`/events/${id}`, "DELETE"), onSuccess: refreshEvents });

  const error = save.error ?? remove.error ?? events.error ?? addEvent.error ?? changeEvent.error ?? removeEvent.error;
  const close = () => { if (!dirty || window.confirm("Discard your unsaved changes?")) onClose(); };

  function submitDetails(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    save.mutate(readApplicationForm(e.currentTarget));
  }

  function submitEvent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const v = Object.fromEntries(new FormData(form)) as Record<string, string>;
    addEvent.mutate(
      { title: v.title, eventType: v.eventType, scheduledAt: new Date(v.scheduledAt).toISOString(), reminderOffsetHours: lead },
      { onSuccess: () => form.reset() },
    );
  }

  const leadToggle = (value: number, onChange: (hours: number) => void) => (
    <div role="group" aria-label="Remind me before" className="flex items-center gap-1 text-xs">
      <span className="mr-1 text-muted">Remind me</span>
      {LEAD_TIMES.map((h) => (
        <button key={h} type="button" aria-pressed={value === h} onClick={() => onChange(h)}
          className={`rounded-full border px-2.5 py-1 ${value === h ? "border-accent bg-accent text-white" : "border-line"}`}>
          {h}h
        </button>
      ))}
      <span className="text-muted">before</span>
    </div>
  );

  return (
    <Modal drawer title={`${application.companyName}: ${application.roleTitle}`} onClose={close}>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error.message}</p>}
      <form onSubmit={submitDetails} onChange={() => setDirty(true)} className="space-y-4">
        <ApplicationFields value={application} full />
        {application.applyUrl && /^https?:\/\//i.test(application.applyUrl) && (
          <a href={application.applyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-accent">
            Open apply link<ExternalLink size={14} />
          </a>
        )}
        <div className="flex justify-between">
          <button type="button" className="btn text-danger" disabled={remove.isPending}
            onClick={() => { if (window.confirm("Delete this application and its events?")) remove.mutate(); }}>
            <Trash2 size={16} />Delete
          </button>
          <button className="btn-primary" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save changes"}</button>
        </div>
        <p role="status" className="text-right text-sm text-muted">{save.isSuccess && !dirty ? "Changes saved" : ""}</p>
      </form>

      <h3 className="mt-4 border-t border-line pt-4 text-base font-bold">Deadlines and events</h3>
      <ul className="mt-2 space-y-3">
        {events.data?.map((event) => (
          <li key={event.id} className="rounded-lg border border-line p-3">
            <div className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" aria-label={`Mark ${event.title} complete`} checked={event.completedAt !== null}
                disabled={changeEvent.isPending}
                onChange={(e) => changeEvent.mutate({ id: event.id, completed: e.target.checked })} />
              <div className="min-w-0 flex-1">
                <p className={`font-medium break-words ${event.completedAt ? "text-muted line-through" : ""}`}>{event.title}</p>
                <p className={`text-sm ${!event.completedAt && new Date(event.scheduledAt) < new Date() ? "text-danger" : "text-muted"}`}>
                  {event.eventType}, {new Date(event.scheduledAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                </p>
              </div>
              <button type="button" aria-label={`Delete ${event.title}`} onClick={() => removeEvent.mutate(event.id)}><Trash2 size={16} /></button>
            </div>
            {!event.completedAt && (
              <div className="mt-2">{leadToggle(event.reminderOffsetHours, (reminderOffsetHours) => changeEvent.mutate({ id: event.id, reminderOffsetHours }))}</div>
            )}
          </li>
        ))}
        {events.data?.length === 0 && <li className="text-sm text-muted">Nothing scheduled yet. Add a deadline below.</li>}
      </ul>

      <form onSubmit={submitEvent} className="mt-4 space-y-3 rounded-lg bg-ground p-3">
        <label className="label">Title<input name="title" required maxLength={200} className="field" placeholder="Submit application" /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Type" name="eventType" options={EVENT_TYPES} />
          <label className="label">Date and time<input name="scheduledAt" type="datetime-local" required className="field" /></label>
        </div>
        {leadToggle(lead, setLead)}
        <button className="btn-primary" disabled={addEvent.isPending}>Add event</button>
      </form>
    </Modal>
  );
}
