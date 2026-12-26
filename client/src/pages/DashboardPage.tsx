import { useQuery } from "@tanstack/react-query";
import { STAGES, type Stage } from "@tracker/shared";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DueSoonStrip } from "../components/DueSoonStrip";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import type { Application, StatsSummary } from "../lib/types";

const STAGE_COLOR: Record<Stage, string> = {
  Wishlist: "#c9ced8", Applied: "#8a93a8", OA: "#384358", Technical: "#161E2F",
  HR: "#541A2E", Offer: "#FFA586", Rejected: "#B51A2B",
};
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Card({ title, note, delay, className = "", children }: {
  title: string; note: string; delay: number; className?: string; children: ReactNode;
}) {
  return (
    <section className={`rise rounded-2xl border border-line bg-white p-5 ${className}`} style={{ animationDelay: `${delay}ms` }}>
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="mb-4 text-sm text-muted">{note}</p>
      {children}
    </section>
  );
}

// Twenty ticks, so each one stands for 5%.
function Ticks({ percent }: { percent: number }) {
  return (
    <div aria-hidden="true" className="mt-3 flex h-5 gap-[3px]">
      {Array.from({ length: 20 }, (_, i) => (
        <span key={i} className={`sprout w-[3px] rounded-full ${i < Math.round(percent / 5) ? "bg-accent" : "bg-line"}`} style={{ animationDelay: `${i * 20}ms` }} />
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const stats = useQuery({ queryKey: ["stats"], queryFn: () => api<StatsSummary>("/stats/summary") });
  // Same cache key as the board, so both screens stay in step.
  const apps = useQuery({
    queryKey: ["applications", "all"],
    queryFn: async () => (await api<{ applications: Application[] }>("/applications")).applications,
  });
  const data = stats.data;
  const list = apps.data ?? [];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const error = stats.error ?? apps.error;
  const top = Math.max(1, ...(data?.sourceBreakdown.map((s) => s.count) ?? []));
  const peak = Math.max(1, ...(data?.weeklyTrend.map((w) => w.count) ?? []));

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-5">
      <header className="rise flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted">{greeting}, {user?.name.split(" ")[0]}</p>
          <h2 className="text-3xl font-bold">
            {data ? `${data.kpis.activePipeline} of your ${data.kpis.total} applications are still in play` : "Your placement overview"}
          </h2>
        </div>
        <Link to="/" className="btn-primary">Open board</Link>
      </header>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error.message} <button className="font-semibold underline" onClick={() => { void stats.refetch(); void apps.refetch(); }}>Retry</button>
        </p>
      )}
      {(stats.isPending || apps.isPending) && <p className="text-muted">Loading your overview…</p>}

      {data && (
        <>
          <Card title="Where everything stands" note="Each bar is one application. Select a bar to open it." delay={60}>
            {list.length === 0 && <p className="text-sm text-muted">Add your first application on the board.</p>}
            <div className="flex h-14 gap-1">
              {[...list].sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage)).map((app, i) => (
                <Link key={app.id} to={`/?open=${app.id}`} title={`${app.companyName}: ${app.stage}`} aria-label={`${app.companyName}: ${app.stage}`}
                  className="sprout max-w-10 min-w-1 flex-1 rounded-md transition-transform hover:-translate-y-1"
                  style={{ background: STAGE_COLOR[app.stage], animationDelay: `${i * 25}ms` }} />
              ))}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {STAGES.map((stage) => (
                <li key={stage} className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full" style={{ background: STAGE_COLOR[stage] }} />
                  {stage}<b>{list.filter((a) => a.stage === stage).length}</b>
                </li>
              ))}
            </ul>
          </Card>

          <dl className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            {[
              { label: "Total applications", value: data.kpis.total, hint: "Everything you track" },
              { label: "Active pipeline", value: data.kpis.activePipeline, hint: "Applied, OA, Technical or HR" },
              { label: "OA to interview", value: `${data.kpis.oaToInterviewRate}%`, hint: "Tests that led to interviews", percent: data.kpis.oaToInterviewRate },
              { label: "Offer rate", value: `${data.kpis.offerRate}%`, hint: "Applications that became offers", percent: data.kpis.offerRate },
              { label: "Avg. time to response", value: data.kpis.avgResponseDays === null ? "No data" : `${data.kpis.avgResponseDays} days`, hint: "From applying to first reply" },
            ].map((kpi, i) => (
              <div key={kpi.label} className="rise rounded-2xl border border-line bg-white p-4 max-lg:last:col-span-2" style={{ animationDelay: `${120 + i * 50}ms` }}>
                <dt className="text-sm font-semibold">{kpi.label}</dt>
                <dd className="mt-2 text-3xl font-bold text-navy tabular-nums">{kpi.value}</dd>
                <dd className="text-sm text-muted">{kpi.hint}</dd>
                {kpi.percent !== undefined && <dd><Ticks percent={kpi.percent} /></dd>}
              </div>
            ))}
          </dl>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2" title="Weekly applications" note="Last 12 weeks. Your busiest week is highlighted." delay={340}>
              <div className="h-56" role="img" aria-label="Applications sent in each of the last 12 weeks">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weeklyTrend} margin={{ left: -28 }}>
                    <CartesianGrid vertical={false} stroke="#ece9e8" />
                    <XAxis dataKey="week" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={12} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                    <Tooltip cursor={{ fill: "#f6f4f2" }} labelFormatter={(week) => `Week of ${shortDate(String(week))}`} />
                    <Bar dataKey="count" name="Applications" radius={6} maxBarSize={28} isAnimationActive={!still}>
                      {data.weeklyTrend.map((w) => <Cell key={w.week} fill={w.count === peak ? "#B51A2B" : "#384358"} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card title="Stage funnel" note="How far your applications got" delay={400}>
              <ul className="space-y-3">
                {data.stageFunnel.map((step) => (
                  <li key={step.stage}>
                    <p className="flex justify-between text-sm font-semibold">{step.stage}<span>{step.count}</span></p>
                    <div className="mt-1 h-3 rounded-full bg-ground">
                      <div className="grow h-full rounded-full bg-linear-to-r from-[#541A2E] to-[#FFA586]"
                        style={{ width: `${(step.count / Math.max(1, data.stageFunnel[0]?.count ?? 1)) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <DueSoonStrip />
        {data && (
          <Card title="Source effectiveness" note="Which portals bring results" delay={520}>
            {data.sourceBreakdown.length === 0 && <p className="text-sm text-muted">No applications sent yet.</p>}
            <ul className="space-y-3">
              {data.sourceBreakdown.map((s) => (
                <li key={s.source} className="grid grid-cols-[9rem_1fr_auto] items-center gap-3 text-sm">
                  <span className="truncate font-semibold" title={s.source}>{s.source}</span>
                  <span className="h-2 rounded-full bg-ground">
                    <span className="grow block h-full rounded-full bg-[#384358]" style={{ width: `${(s.count / top) * 100}%` }} />
                  </span>
                  <span className="text-muted">{s.count} sent, {s.offers} {s.offers === 1 ? "offer" : "offers"}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
