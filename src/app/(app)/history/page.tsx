"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { IncidentStatusBadge, SeverityBadge } from "@/components/ui/status";
import { INCIDENT_STATUS_LABEL, INCIDENT_TYPE_LABEL, SEVERITY_LABEL, SEVERITY_RANK } from "@/lib/labels";
import { useGuardian } from "@/lib/store/store";
import { INCIDENT_STATUSES, INCIDENT_TYPES, SEVERITIES } from "@/lib/types";
import { cn, formatDate, formatDateTime, formatZAR } from "@/lib/utils";
import { Camera, FileText, History, Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";

function HistoryInner() {
  const { state } = useGuardian();
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const [type, setType] = useState(params.get("type") ?? "all");
  const [sev, setSev] = useState("all");
  const [status, setStatus] = useState(params.get("status") ?? "all");
  const [sort, setSort] = useState<"newest" | "oldest" | "priority" | "loss">("newest");

  const lossFor = (id: string) => state.impacts.filter((r) => r.incidentId === id).reduce((s, r) => s + r.totalImpact, 0);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return state.incidents
      .filter((i) => !needle || [i.title, i.description, i.location, i.municipalReference ?? ""].some((s) => s.toLowerCase().includes(needle)))
      .filter((i) => type === "all" || i.type === type)
      .filter((i) => sev === "all" || i.severity === sev)
      .filter((i) => status === "all" || (status === "open" ? i.status !== "resolved" : i.status === status))
      .sort((a, b) => {
        if (sort === "oldest") return a.occurredAt.localeCompare(b.occurredAt);
        if (sort === "priority") return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.occurredAt.localeCompare(a.occurredAt);
        if (sort === "loss") return lossFor(b.id) - lossFor(a.id);
        return b.occurredAt.localeCompare(a.occurredAt);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.incidents, state.impacts, q, type, sev, status, sort]);

  const totalLoss = rows.reduce((s, i) => s + lossFor(i.id), 0);
  const totalHours = rows.reduce((s, i) => s + i.durationHours, 0);
  const activity = useMemo(() => state.activity.filter((a) => a.incidentId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 25), [state.activity]);

  return (
    <div>
      <PageHeader icon={History} title="Incident History" description="Every disruption your business has recorded, with estimated impact, references and the full timeline of actions." />

      <Card className="mb-6">
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <label htmlFor="h-q" className="sr-only">Search incidents</label>
            <Input id="h-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, description, location, reference…" className="pl-9" />
          </div>
          <div>
            <label htmlFor="h-type" className="sr-only">Incident type</label>
            <Select id="h-type" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="all">All types</option>
              {INCIDENT_TYPES.map((t) => <option key={t} value={t}>{INCIDENT_TYPE_LABEL[t]}</option>)}
            </Select>
          </div>
          <div>
            <label htmlFor="h-sev" className="sr-only">Priority</label>
            <Select id="h-sev" value={sev} onChange={(e) => setSev(e.target.value)}>
              <option value="all">All priorities</option>
              {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_LABEL[s]}</option>)}
            </Select>
          </div>
          <div>
            <label htmlFor="h-status" className="sr-only">Status</label>
            <Select id="h-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All statuses</option>
              <option value="open">Open (not resolved)</option>
              {INCIDENT_STATUSES.map((s) => <option key={s} value={s}>{INCIDENT_STATUS_LABEL[s]}</option>)}
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader className="flex-col sm:flex-row sm:items-center">
            <div className="flex-1">
              <CardTitle>{rows.length} incident{rows.length === 1 ? "" : "s"}</CardTitle>
              <CardDescription>{totalHours} hours of disruption · {formatZAR(totalLoss)} estimated losses</CardDescription>
            </div>
            <label htmlFor="h-sort" className="sr-only">Sort</label>
            <Select id="h-sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="h-9 w-auto text-xs">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="priority">Highest priority</option>
              <option value="loss">Highest est. loss</option>
            </Select>
          </CardHeader>
          <CardContent>
            {rows.length === 0 ? (
              <EmptyState icon={Search} title="No incidents found" description="Try clearing the search or filters." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-navy-100 text-left text-xs text-slate-500">
                      <th className="py-2 font-semibold">Incident</th>
                      <th className="py-2 font-semibold">Priority</th>
                      <th className="py-2 font-semibold">Status</th>
                      <th className="py-2 font-semibold">Reference</th>
                      <th className="py-2 text-right font-semibold">Est. impact</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((i) => {
                      const loss = lossFor(i.id);
                      return (
                        <tr key={i.id} className="border-b border-navy-50 align-top hover:bg-navy-50/40">
                          <td className="py-3 pr-3">
                            <Link href={`/incidents/${i.id}`} className="font-semibold text-navy-900 hover:text-brand-700 hover:underline">{i.title}</Link>
                            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                              {INCIDENT_TYPE_LABEL[i.type]} · {formatDate(i.occurredAt)}{i.durationHours ? ` · ${i.durationHours} h` : ""}
                              {i.photoUrl && <Camera className="h-3 w-3" aria-label="Has photo" />}
                              {i.complaintReport && <FileText className="h-3 w-3" aria-label="Complaint prepared" />}
                            </p>
                          </td>
                          <td className="py-3"><SeverityBadge severity={i.severity} /></td>
                          <td className="py-3"><IncidentStatusBadge status={i.status} /></td>
                          <td className="py-3 text-xs">
                            {i.municipalReference ? (
                              <>
                                <span className="font-mono">{i.municipalReference}</span>
                                <p className="text-[10px] text-slate-500">{i.referenceSource === "verified_integration" ? "Verified" : "Owner-supplied"}</p>
                              </>
                            ) : <span className="text-slate-400">—</span>}
                          </td>
                          <td className={cn("tabular py-3 text-right font-semibold", loss ? "text-red-600" : "text-slate-400")}>{loss ? formatZAR(loss) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <div>
              <CardTitle>Activity timeline</CardTitle>
              <CardDescription>Actions and status changes</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ol className="relative space-y-4 border-l-2 border-navy-100 pl-4">
              {activity.map((a) => {
                const inc = state.incidents.find((i) => i.id === a.incidentId);
                return (
                  <li key={a.id} className="relative">
                    <span className={cn("absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white", a.actor === "guardian_ai" ? "bg-brand-500" : a.action === "status_changed" ? "bg-navy-900" : "bg-navy-300")} />
                    {inc && <Link href={`/incidents/${inc.id}`} className="text-[11px] font-semibold text-brand-700 hover:underline">{inc.title}</Link>}
                    <p className="text-xs text-navy-900">{a.description}</p>
                    <p className="text-[10px] text-slate-500">{formatDateTime(a.createdAt)} · {a.actor === "guardian_ai" ? "Guardian AI" : a.actor === "system" ? "System" : "You"}</p>
                  </li>
                );
              })}
              {!activity.length && <li className="text-xs text-slate-500">No activity yet.</li>}
            </ol>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function HistoryPage() {
  return (
    <Suspense>
      <HistoryInner />
    </Suspense>
  );
}
