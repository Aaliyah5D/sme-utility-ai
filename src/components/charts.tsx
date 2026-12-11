"use client";

import { cn, formatZAR } from "@/lib/utils";
import { Table2, BarChart3 } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Validated categorical palette (see dataviz validator): fixed order, never cycled. */
export const SERIES = ["#0E9688", "#3D63A8", "#9A6BD0"] as const;

const axisTick = { fill: "#64748B", fontSize: 11 };

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((s, p) => s + (Number(p.value) || 0), 0);
  return (
    <div className="rounded-xl border border-navy-100 bg-white px-3 py-2 text-xs shadow-lift">
      {label && <p className="mb-1 font-semibold text-navy-900">{label}</p>}
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-navy-700">
          <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} aria-hidden />
          <span className="flex-1">{p.name}</span>
          <span className="tabular font-semibold text-navy-900">{formatZAR(p.value)}</span>
        </p>
      ))}
      {payload.length > 1 && (
        <p className="mt-1 flex justify-between border-t border-navy-50 pt-1 font-semibold text-navy-900">
          <span>Total</span>
          <span className="tabular">{formatZAR(total)}</span>
        </p>
      )}
    </div>
  );
}

/** Toggle between chart and an accessible table view. */
export function ChartFrame({ children, table, height = 260 }: { children: React.ReactNode; table: React.ReactNode; height?: number }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button
          onClick={() => setAsTable((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-navy-50 hover:text-navy-800"
          aria-pressed={asTable}
        >
          {asTable ? <BarChart3 className="h-3.5 w-3.5" /> : <Table2 className="h-3.5 w-3.5" />}
          {asTable ? "Chart view" : "Table view"}
        </button>
      </div>
      {asTable ? <div className="overflow-x-auto">{table}</div> : <div style={{ height }}>{children}</div>}
    </div>
  );
}

export interface SeriesDef {
  key: string;
  name: string;
}

export function StackedBars({ data, series, height = 260 }: { data: Record<string, string | number>[]; series: SeriesDef[]; height?: number }) {
  const table = (
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b border-navy-100 text-left text-slate-500">
          <th className="py-1.5 font-semibold">Month</th>
          {series.map((s) => (
            <th key={s.key} className="py-1.5 text-right font-semibold">{s.name}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.map((d) => (
          <tr key={String(d.label)} className="border-b border-navy-50">
            <td className="py-1.5">{d.label}</td>
            {series.map((s) => (
              <td key={s.key} className="tabular py-1.5 text-right">{formatZAR(Number(d[s.key]))}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <ChartFrame table={table} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -8 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="#E1E7F0" strokeDasharray="0" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} />
          <YAxis tickLine={false} axisLine={false} tick={axisTick} width={56} tickFormatter={(v: number) => (v >= 1000 ? `R${(v / 1000).toFixed(1)}k` : `R${v}`)} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "#F1F4F9" }} />
          {series.length > 1 && <Legend iconType="square" iconSize={9} wrapperStyle={{ fontSize: 11, paddingTop: 6 }} formatter={(v: string) => <span style={{ color: "#364A6E" }}>{v}</span>} />}
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.name}
              stackId="a"
              fill={SERIES[i]}
              stroke="#fff"
              strokeWidth={2}
              radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
              maxBarSize={44}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export function Donut({ data, height = 220, centerLabel, centerValue }: { data: { name: string; value: number }[]; height?: number; centerLabel: string; centerValue: string }) {
  const nonZero = data.filter((d) => d.value > 0);
  const table = (
    <table className="w-full text-xs">
      <tbody>
        {data.map((d) => (
          <tr key={d.name} className="border-b border-navy-50">
            <td className="py-1.5">{d.name}</td>
            <td className="tabular py-1.5 text-right font-semibold">{formatZAR(d.value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <ChartFrame table={table} height={height}>
      <div className="relative h-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={nonZero} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={2} stroke="#fff" strokeWidth={2} cornerRadius={4}>
              {nonZero.map((d) => (
                <Cell key={d.name} fill={SERIES[data.findIndex((x) => x.name === d.name) % SERIES.length]} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular text-lg font-bold text-navy-900">{centerValue}</span>
          <span className="text-[11px] text-slate-500">{centerLabel}</span>
        </div>
      </div>
    </ChartFrame>
  );
}

export function LegendList({ items }: { items: { name: string; value: string }[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((it, i) => (
        <li key={it.name} className="flex items-center gap-2 text-xs">
          <span className={cn("h-2.5 w-2.5 rounded-sm")} style={{ background: SERIES[i % SERIES.length] }} aria-hidden />
          <span className="flex-1 text-navy-700">{it.name}</span>
          <span className="tabular font-semibold text-navy-900">{it.value}</span>
        </li>
      ))}
    </ul>
  );
}
