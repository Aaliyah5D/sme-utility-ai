"use client";

import { IncidentForm } from "@/components/incident-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, Tabs } from "@/components/ui/misc";
import { IncidentStatusBadge, SeverityBadge } from "@/components/ui/status";
import { INCIDENT_STATUS_LABEL, INCIDENT_TYPE_LABEL } from "@/lib/labels";
import { useGuardian } from "@/lib/store/store";
import { INCIDENT_STATUSES, type Incident } from "@/lib/types";
import { cn, formatDateTime, formatZAR, relativeTime } from "@/lib/utils";
import { Camera, FileText, Plus, Siren, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";

function IncidentRow({ i, loss }: { i: Incident; loss: number }) {
  return (
    <Link href={`/incidents/${i.id}`} className="flex flex-col gap-2 rounded-xl border border-navy-100 p-3.5 transition hover:border-brand-300 hover:bg-brand-50/30 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-navy-900">{i.title}</p>
          <SeverityBadge severity={i.severity} />
          {i.photoUrl && <Camera className="h-3.5 w-3.5 text-slate-400" aria-label="Has photo" />}
          {i.complaintReport && <FileText className="h-3.5 w-3.5 text-slate-400" aria-label="Complaint prepared" />}
        </div>
        <p className="mt-0.5 truncate text-xs text-slate-500">{INCIDENT_TYPE_LABEL[i.type]} · {i.location} · {formatDateTime(i.occurredAt)}</p>
      </div>
      <div className="flex items-center gap-3">
        {loss > 0 && <span className="tabular text-xs font-semibold text-red-600">est. {formatZAR(loss, { whole: true })}</span>}
        <IncidentStatusBadge status={i.status} />
      </div>
    </Link>
  );
}

function IncidentsInner() {
  const { state } = useGuardian();
  const params = useSearchParams();
  const [showForm, setShowForm] = useState(params.get("new") === "1");
  const [view, setView] = useState<"list" | "board">("list");
  const incidents = useMemo(() => [...state.incidents].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)), [state.incidents]);
  const lossFor = (id: string) => state.impacts.filter((r) => r.incidentId === id).reduce((s, r) => s + r.totalImpact, 0);
  const open = incidents.filter((i) => i.status !== "resolved");

  return (
    <div>
      <PageHeader
        icon={Siren}
        title="Incident Reporting"
        description="Record outages, water cuts, potholes and other service-delivery problems, then prepare a professional complaint to lodge with your municipality."
        actions={
          <Button onClick={() => setShowForm((v) => !v)} variant={showForm ? "secondary" : "primary"}>
            {showForm ? <><X className="h-4 w-4" /> Close form</> : <><Plus className="h-4 w-4" /> Report an incident</>}
          </Button>
        }
      />

      {showForm && (
        <Card className="mb-6 animate-fade-up border-brand-200">
          <CardHeader>
            <div>
              <CardTitle>Report an infrastructure incident</CardTitle>
              <CardDescription>Saved in your records. Nothing is sent to the municipality until you lodge the prepared complaint yourself.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <IncidentForm onDone={() => setShowForm(false)} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex-col sm:flex-row sm:items-center">
          <div className="flex-1">
            <CardTitle>Current incidents</CardTitle>
            <CardDescription>{open.length} open · {incidents.length} total</CardDescription>
          </div>
          <Tabs value={view} onChange={setView} options={[{ value: "list", label: "List" }, { value: "board", label: "Status tracking" }]} />
        </CardHeader>
        <CardContent>
          {incidents.length === 0 ? (
            <EmptyState icon={Siren} title="No incidents yet" description="When an outage or service problem affects your business, record it here so you have evidence and can track the municipality's response." action={<Button size="sm" onClick={() => setShowForm(true)}>Report an incident</Button>} />
          ) : view === "list" ? (
            <div className="space-y-2">
              {open.map((i) => <IncidentRow key={i.id} i={i} loss={lossFor(i.id)} />)}
              {open.length === 0 && <p className="text-sm text-slate-500">No open incidents. 🎉</p>}
              {incidents.length > open.length && (
                <p className="pt-2 text-xs text-slate-500">
                  {incidents.length - open.length} resolved incident(s) — see <Link className="font-semibold text-brand-700 underline" href="/history">Incident History</Link>.
                </p>
              )}
            </div>
          ) : (
            <div className="grid gap-3 overflow-x-auto md:grid-cols-5">
              {INCIDENT_STATUSES.map((s) => {
                const col = incidents.filter((i) => i.status === s);
                return (
                  <div key={s} className="min-w-[200px] rounded-xl bg-navy-50/70 p-2.5">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="text-xs font-bold text-navy-800">{INCIDENT_STATUS_LABEL[s]}</span>
                      <span className="rounded-full bg-white px-1.5 text-[10px] font-bold text-navy-600">{col.length}</span>
                    </div>
                    <div className="space-y-2">
                      {col.map((i) => (
                        <Link key={i.id} href={`/incidents/${i.id}`} className={cn("block rounded-lg bg-white p-2.5 shadow-sm ring-1 ring-navy-100 hover:ring-brand-300")}>
                          <p className="text-xs font-semibold leading-snug text-navy-900">{i.title}</p>
                          <div className="mt-1.5 flex items-center justify-between gap-1">
                            <SeverityBadge severity={i.severity} />
                            <span className="text-[10px] text-slate-500">{relativeTime(i.occurredAt)}</span>
                          </div>
                        </Link>
                      ))}
                      {!col.length && <p className="px-1 py-3 text-center text-[11px] text-slate-400">None</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function IncidentsPage() {
  return (
    <Suspense>
      <IncidentsInner />
    </Suspense>
  );
}
