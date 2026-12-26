import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { DueSoonStrip } from "../components/DueSoonStrip";
import { api } from "../lib/api";
import type { StatsSummary } from "../lib/types";

const ACCENT = "#3346d3";
const SOFT = "#7c86b0";
const GREEN = "#17804f";
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

function ChartCard({ title, note, empty, wide, children }: {
  title: string; note: string; empty: boolean; wide?: boolean; children: ReactElement;
}) {
  return (
    <section className={`rounded-xl border border-line bg-white p-4 ${wide ? "lg:col-span-2" : ""}`}>
      <h2 className="font-bold">{title}</h2>
      <p className="mb-3 text-sm text-muted">{note}</p>
      {empty ? <p className="grid h-64 place-items-center text-sm text-muted">Add and apply to jobs to see this chart.</p> : (
        <div className="h-64" role="img" aria-label={`${title}. ${note}`}>
          <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const stats = useQuery({ queryKey: ["stats"], queryFn: () => api<StatsSummary>("/stats/summary") });
  const data = stats.data;
  const kpis = data && [
    ["Total applications", data.kpis.total],
    ["Active pipeline", data.kpis.activePipeline],
    ["OA to interview", `${data.kpis.oaToInterviewRate}%`],
    ["Offer rate", `${data.kpis.offerRate}%`],
    ["Avg. time to response", data.kpis.avgResponseDays === null ? "No data" : `${data.kpis.avgResponseDays} days`],
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <DueSoonStrip />
      {stats.error && (
        <p role="alert" className="text-sm text-danger">
          {stats.error.message} <button className="font-semibold underline" onClick={() => stats.refetch()}>Retry</button>
        </p>
      )}
      {stats.isPending && <p className="text-muted">Loading statistics…</p>}
      {data && kpis && (
        <>
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {kpis.map(([label, value]) => (
              <div key={label} className="rounded-xl border border-line bg-white p-4">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="mt-1 font-display text-2xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Stage funnel" note="Applications that got at least this far" empty={data.stageFunnel.every((s) => !s.count)}>
              <BarChart data={data.stageFunnel} layout="vertical" margin={{ right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="stage" width={80} tick={{ fontSize: 13 }} />
                <Tooltip />
                <Bar dataKey="count" name="Applications" fill={ACCENT} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ChartCard>
            <ChartCard title="Weekly applications" note="Last 12 weeks, by week starting Monday" empty={data.weeklyTrend.every((w) => !w.count)}>
              <AreaChart data={data.weeklyTrend} margin={{ right: 16, left: -24 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="week" tickFormatter={shortDate} minTickGap={16} />
                <YAxis allowDecimals={false} />
                <Tooltip labelFormatter={(week) => `Week of ${shortDate(String(week))}`} />
                <Area dataKey="count" name="Applications" stroke={ACCENT} fill={ACCENT} fillOpacity={0.15} />
              </AreaChart>
            </ChartCard>
            <ChartCard wide title="Source effectiveness" note="Applications and offers from each portal" empty={data.sourceBreakdown.length === 0}>
              <BarChart data={data.sourceBreakdown} margin={{ left: 24 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="source" interval={0} angle={-25} textAnchor="end" height={70} tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend verticalAlign="top" />
                <Bar dataKey="count" name="Applications" fill={SOFT} radius={[4, 4, 0, 0]} />
                <Bar dataKey="offers" name="Offers" fill={GREEN} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}
