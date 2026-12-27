import {
  closestCorners, DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDroppable,
  useSensor, useSensors, type DragEndEvent, type DragOverEvent,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatCompensation, JOB_TYPES, PRIORITIES, STAGES, WORK_MODES, type Stage } from "@tracker/shared";
import { Plus, Search } from "lucide-react";
import { useDeferredValue, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { downloadApplications } from "../lib/exportCsv";
import type { Application } from "../lib/types";
import { ApplicationDrawer } from "./ApplicationDrawer";
import { ApplicationFields, readApplicationForm } from "./ApplicationFields";
import { Modal } from "./Modal";

type Columns = Record<Stage, string[]>;
interface Move { id: string; stage: Stage; position_index: number }

const ALL = ["applications", "all"];
const STEP = 1024;
// The bar deepens as an application gets further; green and red mark the outcomes.
const STAGE_COLOR: Record<Stage, string> = {
  Wishlist: "#c9ced8", Applied: "#8a93a8", OA: "#384358", Technical: "#161E2F",
  HR: "#541A2E", Offer: "#FFA586", Rejected: "#B51A2B",
};
const PRIORITY_STYLE = { High: "bg-red-50 text-danger", Medium: "bg-amber-50 text-amber-800", Low: "bg-slate-100 text-muted" };

function CardBody({ app }: { app: Application }) {
  return (
    <>
      <p className="font-semibold break-words">{app.companyName}</p>
      <p className="text-sm break-words text-muted">{app.roleTitle}</p>
      {app.ctcOrStipend !== null && <p className="mt-2 text-sm font-medium">{formatCompensation(app.ctcOrStipend, app.jobType)}</p>}
      <div className="mt-2 flex flex-wrap gap-1 text-xs">
        <span className={`rounded px-1.5 py-0.5 ${PRIORITY_STYLE[app.priority]}`}>{app.priority}</span>
        <span className="rounded bg-ground px-1.5 py-0.5">{app.jobType}</span>
        <span className="rounded bg-ground px-1.5 py-0.5">{app.workMode}</span>
      </div>
    </>
  );
}

function Card({ app, onOpen }: { app: Application; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: app.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      onKeyDown={(e) => { listeners?.onKeyDown?.(e); if (e.key === "Enter") onOpen(); }}
      className={`cursor-grab rounded border border-line bg-white p-3 shadow-sm select-none hover:border-accent ${isDragging ? "opacity-40" : ""}`}
    >
      <CardBody app={app} />
    </li>
  );
}

function Column({ stage, apps, onOpen }: { stage: Stage; apps: Application[]; onOpen: (id: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  return (
    <section className="flex w-64 shrink-0 flex-col overflow-hidden rounded-md border border-line bg-slate-100">
      <h2 className="flex justify-between border-t-4 bg-white px-3 py-2 font-bold" style={{ borderColor: STAGE_COLOR[stage] }}>
        {stage}<span className="rounded bg-ground px-2 text-sm text-muted">{apps.length}</span>
      </h2>
      <SortableContext items={apps.map((a) => a.id)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className={`min-h-32 flex-1 space-y-2 overflow-y-auto p-2 ${isOver ? "bg-accent/10" : ""}`}>
          {apps.map((app) => <Card key={app.id} app={app} onOpen={() => onOpen(app.id)} />)}
          {apps.length === 0 && <li className="rounded-lg border border-dashed border-line p-3 text-sm text-muted">Drop a card here</li>}
        </ul>
      </SortableContext>
    </section>
  );
}

export function KanbanBoard() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ job_type: "", priority: "", work_mode: "", q: "" });
  const [draft, setDraft] = useState<Columns | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  // Kept in the URL so notifications can open an application directly.
  const [search, setSearch] = useSearchParams();
  const selectedId = search.get("open");
  const setSelectedId = (id: string | null) => setSearch(id ? { open: id } : {}, { replace: true });
  const [adding, setAdding] = useState(false);

  const all = useQuery({
    queryKey: ALL,
    queryFn: async () => (await api<{ applications: Application[] }>("/applications")).applications,
  });
  const params = useDeferredValue(new URLSearchParams(Object.entries(filters).filter(([, v]) => v.trim())).toString());
  const filtered = useQuery({
    queryKey: ["applications", params],
    queryFn: async () => (await api<{ applications: Application[] }>(`/applications?${params}`)).applications,
    enabled: params !== "",
    placeholderData: (previous) => previous,
  });

  const apps = all.data ?? [];
  const byId = new Map(apps.map((a) => [a.id, a]));
  const matches = params && filtered.data ? new Set(filtered.data.map((a) => a.id)) : null;
  const column = (stage: Stage) => apps.filter((a) => a.stage === stage).sort((a, b) => a.positionIndex - b.positionIndex);
  const visible = Object.fromEntries(STAGES.map((s) => [
    s, column(s).filter((a) => !matches || matches.has(a.id)).map((a) => a.id),
  ])) as Columns;
  const columns = draft ?? visible;

  const move = useMutation({
    mutationKey: ["move"],
    scope: { id: "move" }, // send moves one at a time, in order
    mutationFn: ({ id, ...body }: Move) => api(`/applications/${id}/move`, "PATCH", body),
    onMutate: async ({ id, stage, position_index }) => {
      await queryClient.cancelQueries({ queryKey: ALL });
      const previous = queryClient.getQueryData<Application[]>(ALL);
      queryClient.setQueryData<Application[]>(ALL, (old) =>
        old?.map((a) => (a.id === id ? { ...a, stage, positionIndex: position_index } : a)));
      return { previous };
    },
    onError: (_error, _move, context) => queryClient.setQueryData(ALL, context?.previous),
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: ["move"] }) === 1) {
        return queryClient.invalidateQueries({ queryKey: ["applications"] });
      }
    },
  });

  const create = useMutation({
    mutationFn: (body: object) => api("/applications", "POST", body),
    onSuccess: () => { setAdding(false); return queryClient.invalidateQueries({ queryKey: ["applications"] }); },
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  const stageOf = (cols: Columns, id: string) =>
    STAGES.find((s) => s === id) ?? STAGES.find((s) => cols[s].includes(id));
  const reset = () => { setDraft(null); setActiveId(null); };

  function dragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    const id = String(active.id);
    setDraft((current) => {
      const cols = current ?? visible;
      const from = stageOf(cols, id);
      const to = stageOf(cols, String(over.id));
      if (!from || !to || from === to) return cols;
      const target = [...cols[to]];
      const overIndex = target.indexOf(String(over.id));
      target.splice(overIndex < 0 ? target.length : overIndex, 0, id);
      return { ...cols, [from]: cols[from].filter((x) => x !== id), [to]: target };
    });
  }

  function dragEnd({ active, over }: DragEndEvent) {
    const id = String(active.id);
    const stage = stageOf(columns, id);
    reset();
    const app = byId.get(id);
    if (!over || !stage || !app) return;

    const overIndex = columns[stage].indexOf(String(over.id));
    const list = overIndex < 0 ? columns[stage] : arrayMove(columns[stage], columns[stage].indexOf(id), overIndex);
    if (app.stage === stage && list.join() === visible[stage].join()) return;

    // Fractional index: land between the neighbours in the full (unfiltered) column.
    const full = column(stage).filter((a) => a.id !== id);
    const index = list.indexOf(id);
    const previous = full.findIndex((a) => a.id === list[index - 1]);
    const next = full.findIndex((a) => a.id === list[index + 1]);
    const at = previous >= 0 ? previous + 1 : next >= 0 ? next : full.length;
    const above = full[at - 1]?.positionIndex;
    const below = full[at]?.positionIndex;
    const position_index =
      above === undefined ? (below === undefined ? STEP : below - STEP)
        : below === undefined ? above + STEP : (above + below) / 2;
    move.mutate({ id, stage, position_index });
  }

  function quickAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { stage, fields } = readApplicationForm(event.currentTarget);
    create.mutate({ ...fields, stage });
  }

  const dropdown = (key: "job_type" | "priority" | "work_mode", label: string, options: readonly string[]) => (
    <select aria-label={label} value={filters[key]} onChange={(e) => setFilters({ ...filters, [key]: e.target.value })} className="field mt-0 w-auto">
      <option value="">{label}: all</option>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );
  const selected = selectedId ? byId.get(selectedId) : undefined;
  const error = all.error ?? filtered.error ?? move.error;

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <Search size={16} className="absolute top-2.5 left-2.5 text-muted" />
          <input type="search" aria-label="Search applications" placeholder="Search company, role, city" maxLength={100}
            value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} className="field mt-0 w-60 pl-8" />
        </label>
        {dropdown("job_type", "Job type", JOB_TYPES)}
        {dropdown("priority", "Priority", PRIORITIES)}
        {dropdown("work_mode", "Work mode", WORK_MODES)}
        <button className="btn ml-auto" disabled={apps.length === 0} onClick={() => downloadApplications(apps)}>Download CSV</button>
<button className="btn-primary" onClick={() => { create.reset(); setAdding(true); }}><Plus size={16} />Add application</button>
      </div>

      {error && <p role="alert" className="text-sm text-danger">{move.error ? "Move not saved: " : ""}{error.message}</p>}
      {all.isPending ? <p className="text-muted">Loading your applications…</p> : (
        <DndContext sensors={sensors} collisionDetection={closestCorners}
          onDragStart={({ active }) => { setActiveId(String(active.id)); setDraft(visible); }}
          onDragOver={dragOver} onDragEnd={dragEnd} onDragCancel={reset}>
          <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-2">
            {STAGES.map((stage) => (
              <Column key={stage} stage={stage} onOpen={setSelectedId}
                apps={columns[stage].flatMap((id) => byId.get(id) ?? [])} />
            ))}
          </div>
          <DragOverlay>
            {activeId && byId.get(activeId) && (
              <div className="rotate-2 rounded-lg border border-accent bg-white p-3 shadow-lg"><CardBody app={byId.get(activeId)!} /></div>
            )}
          </DragOverlay>
        </DndContext>
      )}

      {adding && (
        <Modal title="Add application" onClose={() => setAdding(false)}>
          <form onSubmit={quickAdd} className="space-y-4">
            <ApplicationFields />
            {create.error && <p role="alert" className="text-sm text-danger">{create.error.message}</p>}
            <button className="btn-primary w-full" disabled={create.isPending}>Add application</button>
          </form>
        </Modal>
      )}
      {selected && (
        <ApplicationDrawer key={selected.id} application={selected} onClose={() => setSelectedId(null)}
          endPosition={(stage) => (column(stage).at(-1)?.positionIndex ?? 0) + STEP} />
      )}
    </div>
  );
}
