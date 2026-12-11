"use client";

import { StackedBars } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { saveImpact } from "@/lib/client/actions";
import { lastNMonths } from "@/lib/engine/derive";
import { ESTIMATE_DISCLAIMER, calculateImpact } from "@/lib/engine/impact";
import { INCIDENT_TYPE_LABEL } from "@/lib/labels";
import { impactReport } from "@/lib/report/templates";
import { useGuardian } from "@/lib/store/store";
import { INCIDENT_TYPES, type IncidentType } from "@/lib/types";
import { cn, downloadText, formatDate, formatZAR, round2 } from "@/lib/utils";
import { Calculator, Download, Info, Save, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";

function NumberField({ id, label, value, onChange, hint, prefix = "R", step = "1" }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string; prefix?: string; step?: string }) {
  const invalid = value !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0);
  return (
    <Field label={label} htmlFor={id} hint={hint} error={invalid ? "Enter a positive number" : undefined}>
      <div className="relative">
        {prefix && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">{prefix}</span>}
        <Input id={id} type="number" inputMode="decimal" min={0} step={step} value={value} onChange={(e) => onChange(e.target.value)} className={cn(prefix && "pl-8", "tabular")} aria-invalid={invalid} />
      </div>
    </Field>
  );
}

function ImpactInner() {
  const store = useGuardian();
  const { state, business, remove } = store;
  const params = useSearchParams();
  const { confirm, node } = useConfirm();
  const preIncident = state.incidents.find((i) => i.id === params.get("incident"));

  const [incidentId, setIncidentId] = useState(preIncident?.id ?? "");
  const [type, setType] = useState<IncidentType>(preIncident?.type ?? "electricity_outage");
  const [hours, setHours] = useState(preIncident?.durationHours ? String(preIncident.durationHours) : "4");
  const [rate, setRate] = useState(String(business.hourlyRevenue || ""));
  const [missed, setMissed] = useState("0");
  const [overlap, setOverlap] = useState(true);
  const [stock, setStock] = useState("0");
  const [extra, setExtra] = useState("0");
  const [other, setOther] = useState("0");
  const [notes, setNotes] = useState("");

  const n = (v: string) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
  const input = { durationHours: n(hours), hourlyRevenue: n(rate), missedSales: n(missed), missedSalesOverlap: overlap, damagedStock: n(stock), additionalExpenses: n(extra), otherLosses: n(other) };
  const result = calculateImpact(input);
  const maxLine = Math.max(...result.lines.map((l) => l.amount), 1);

  const pickIncident = (id: string) => {
    setIncidentId(id);
    const inc = state.incidents.find((i) => i.id === id);
    if (inc) {
      setType(inc.type);
      if (inc.durationHours) setHours(String(inc.durationHours));
    }
  };

  const save = () => {
    if (result.totalImpact <= 0) return toast.error("Enter at least one loss figure before saving.");
    saveImpact(store, { incidentId: incidentId || undefined, disruptionType: type, ...input, revenueLoss: result.revenueLoss, totalImpact: result.totalImpact, notes: notes.trim() || undefined });
    toast.success("Estimate saved", { description: incidentId ? "Linked to the incident and included in its complaint report." : "Saved to your impact records." });
  };

  const records = useMemo(() => [...state.impacts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [state.impacts]);
  const monthly = useMemo(
    () =>
      lastNMonths(6).map((m) => ({
        label: m.label,
        losses: round2(state.impacts.filter((r) => { const d = new Date(r.createdAt); return d >= m.start && d < m.end; }).reduce((s, r) => s + r.totalImpact, 0)),
      })),
    [state.impacts],
  );
  const byType = INCIDENT_TYPES.map((t) => ({ t, v: state.impacts.filter((r) => r.disruptionType === t).reduce((s, r) => s + r.totalImpact, 0) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const allTotal = records.reduce((s, r) => s + r.totalImpact, 0);

  return (
    <div>
      <PageHeader icon={Calculator} title="Business Impact" description="Put a number on what service disruptions cost your business. All arithmetic is done by a transparent calculation engine — not by AI." />

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <div>
              <CardTitle>Loss calculator</CardTitle>
              <CardDescription>Figures update as you type</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Link to incident" htmlFor="imp-inc" optional className="sm:col-span-2">
              <Select id="imp-inc" value={incidentId} onChange={(e) => pickIncident(e.target.value)}>
                <option value="">Not linked</option>
                {[...state.incidents].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).map((i) => (
                  <option key={i.id} value={i.id}>{i.title} ({formatDate(i.occurredAt)})</option>
                ))}
              </Select>
            </Field>
            <Field label="Type of disruption" htmlFor="imp-type">
              <Select id="imp-type" value={type} onChange={(e) => setType(e.target.value as IncidentType)}>
                {INCIDENT_TYPES.map((t) => <option key={t} value={t}>{INCIDENT_TYPE_LABEL[t]}</option>)}
              </Select>
            </Field>
            <NumberField id="imp-hours" label="Duration (hours)" value={hours} onChange={setHours} prefix="" step="0.5" hint="Trading hours affected" />
            <NumberField id="imp-rate" label="Estimated hourly revenue" value={rate} onChange={setRate} hint={`Your profile default: ${formatZAR(business.hourlyRevenue)}/h`} />
            <NumberField id="imp-missed" label="Missed sales" value={missed} onChange={setMissed} hint="Specific sales you lost" />
            <fieldset className="rounded-xl border border-navy-100 p-3 sm:col-span-2">
              <legend className="px-1 text-xs font-semibold text-navy-700">Do the missed sales describe the same loss as the hourly revenue?</legend>
              <div className="mt-1 flex flex-col gap-2 text-sm sm:flex-row sm:gap-6">
                <label className="flex items-start gap-2"><input type="radio" name="overlap" checked={overlap} onChange={() => setOverlap(true)} className="mt-1 accent-brand-600" /> <span>Yes — same loss <span className="block text-[11px] text-slate-500">Counted once (the larger estimate)</span></span></label>
                <label className="flex items-start gap-2"><input type="radio" name="overlap" checked={!overlap} onChange={() => setOverlap(false)} className="mt-1 accent-brand-600" /> <span>No — additional <span className="block text-[11px] text-slate-500">e.g. a cancelled bulk order</span></span></label>
              </div>
            </fieldset>
            <NumberField id="imp-stock" label="Damaged stock value" value={stock} onChange={setStock} hint="Spoiled or damaged goods" />
            <NumberField id="imp-extra" label="Additional expenses" value={extra} onChange={setExtra} hint="Fuel, ice, bottled water, transport" />
            <NumberField id="imp-other" label="Other operational losses" value={other} onChange={setOther} />
            <Field label="Notes" htmlFor="imp-notes" optional className="sm:col-span-2">
              <Textarea id="imp-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} className="min-h-16" placeholder="What was lost? Any receipts?" />
            </Field>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card className="overflow-hidden">
            <div className="bg-navy-900 px-5 py-5 text-white">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-navy-300">Total estimated financial impact</p>
                <Badge tone="orange">Estimate</Badge>
              </div>
              <p className="tabular mt-1 text-4xl font-bold tracking-tight">{formatZAR(result.totalImpact)}</p>
              <p className="mt-1 text-xs text-navy-300">{input.durationHours} hour{input.durationHours === 1 ? "" : "s"} · {INCIDENT_TYPE_LABEL[type]}</p>
            </div>
            <CardContent>
              <p className="mb-3 text-xs font-semibold text-navy-700">How this was calculated</p>
              <ul className="space-y-3">
                {result.lines.map((l) => (
                  <li key={l.label}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className={cn("font-medium", !l.counted && "text-slate-400 line-through")}>{l.label}</span>
                      <span className={cn("tabular font-semibold", !l.counted && "text-slate-400")}>{formatZAR(l.amount)}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-navy-50" aria-hidden>
                      <div className={cn("h-full rounded-full", l.counted ? "bg-brand-600" : "bg-navy-200")} style={{ width: `${(l.amount / maxLine) * 100}%` }} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">{l.explanation}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-4 space-y-1 rounded-xl bg-navy-50 p-3 font-mono text-[11px] text-navy-700">
                <p>Revenue loss = {input.durationHours} h × {formatZAR(input.hourlyRevenue)} = {formatZAR(result.revenueLoss)}</p>
                <p>Total = {formatZAR(result.salesLoss)} trading + {formatZAR(result.damagedStock)} stock + {formatZAR(result.additionalExpenses)} expenses + {formatZAR(result.otherLosses)} other</p>
              </div>
              {result.warnings.map((w) => (
                <p key={w} className="mt-2 flex gap-1.5 text-[11px] text-amber-800"><TriangleAlert className="h-3.5 w-3.5 shrink-0" />{w}</p>
              ))}
              <p className="mt-3 flex gap-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900"><Info className="h-3.5 w-3.5 shrink-0" />{ESTIMATE_DISCLAIMER}</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button onClick={save}><Save className="h-4 w-4" /> Save estimate</Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    const inc = state.incidents.find((i) => i.id === incidentId);
                    downloadText(`impact-estimate-${new Date().toISOString().slice(0, 10)}.md`, impactReport({ id: "draft", disruptionType: type, ...input, revenueLoss: result.revenueLoss, totalImpact: result.totalImpact, notes, createdAt: new Date().toISOString(), incidentId }, business, inc));
                  }}
                >
                  <Download className="h-4 w-4" /> Report
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Estimated losses by month</CardTitle>
              <CardDescription>All saved estimates · {formatZAR(allTotal, { whole: true })} total</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <StackedBars data={monthly} series={[{ key: "losses", name: "Estimated losses" }]} height={220} />
            {byType.length > 0 && (
              <ul className="mt-4 space-y-1.5 border-t border-navy-50 pt-3 text-xs">
                {byType.map((x) => (
                  <li key={x.t} className="flex justify-between"><span className="text-slate-600">{INCIDENT_TYPE_LABEL[x.t]}</span><span className="tabular font-semibold">{formatZAR(x.v)}</span></li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Saved impact records</CardTitle>
              <CardDescription>{records.length} estimate(s)</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {records.length === 0 ? (
              <EmptyState icon={Calculator} title="No estimates saved" description="Use the calculator above and save the result against an incident." />
            ) : (
              <ul className="space-y-2">
                {records.map((r) => {
                  const inc = state.incidents.find((i) => i.id === r.incidentId);
                  return (
                    <li key={r.id} className="flex flex-col gap-2 rounded-xl border border-navy-100 p-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-navy-900">
                          {inc ? <Link href={`/incidents/${inc.id}`} className="hover:underline">{inc.title}</Link> : INCIDENT_TYPE_LABEL[r.disruptionType]}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatDate(r.createdAt)} · {r.durationHours} h × {formatZAR(r.hourlyRevenue, { whole: true })}/h · stock {formatZAR(r.damagedStock, { whole: true })} · expenses {formatZAR(r.additionalExpenses, { whole: true })}
                        </p>
                      </div>
                      <span className="tabular text-base font-bold text-navy-900">{formatZAR(r.totalImpact)}</span>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => downloadText(`impact-${r.id.slice(0, 8)}.md`, impactReport(r, business, inc))} aria-label="Download impact report"><Download className="h-3.5 w-3.5" /></Button>
                        <Button size="sm" variant="ghost" aria-label="Delete estimate" onClick={async () => { if (await confirm("Delete estimate?", `The ${formatZAR(r.totalImpact)} estimate will be removed.`, "Delete")) remove("impacts", r.id); }}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      {node}
    </div>
  );
}

export default function ImpactPage() {
  return (
    <Suspense>
      <ImpactInner />
    </Suspense>
  );
}
