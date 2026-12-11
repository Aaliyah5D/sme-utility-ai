"use client";

import { PhotoUpload } from "@/components/photo-upload";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, useConfirm } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { Markdown } from "@/components/ui/markdown";
import { EmptyState, SimulationNotice } from "@/components/ui/misc";
import { IncidentStatusBadge, SeverityBadge } from "@/components/ui/status";
import { postJson } from "@/lib/client/actions";
import { INCIDENT_TIPS } from "@/lib/engine/incident-tips";
import { INCIDENT_STATUS_LABEL, INCIDENT_TYPE_LABEL } from "@/lib/labels";
import { useGuardian } from "@/lib/store/store";
import { INCIDENT_STATUSES, type ComplaintReport, type IncidentStatus } from "@/lib/types";
import { cn, downloadText, formatDateTime, formatZAR, nowIso, slugify } from "@/lib/utils";
import { ArrowLeft, BotMessageSquare, Calculator, Check, ClipboardCopy, Download, FileText, History, Lightbulb, RefreshCw, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

function IncidentDetail() {
  const { id } = useParams<{ id: string }>();
  const store = useGuardian();
  const { state, business, updateIncident, remove } = store;
  const router = useRouter();
  const params = useSearchParams();
  const { confirm, node } = useConfirm();
  const incident = state.incidents.find((i) => i.id === id);
  const [generating, setGenerating] = useState<"complaint" | "follow_up" | null>(null);
  const [followUp, setFollowUp] = useState<string | null>(null);
  const [statusOpen, setStatusOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<IncidentStatus>("submitted");
  const [reference, setReference] = useState("");
  const [copied, setCopied] = useState(false);
  const autoPrepared = useRef(false);

  const impacts = incident ? state.impacts.filter((r) => r.incidentId === incident.id) : [];
  const totalLoss = impacts.reduce((s, r) => s + r.totalImpact, 0);
  const timeline = incident ? state.activity.filter((a) => a.incidentId === incident.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : [];

  const generate = async (kind: "complaint" | "follow_up") => {
    if (!incident) return;
    setGenerating(kind);
    try {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { photoUrl, complaintReport, ...rest } = incident;
      const r = await postJson<{ content: string; generatedBy: "grok" | "template"; model?: string; grokError?: string }>("/api/report", {
        kind,
        incident: { ...rest, hasPhoto: Boolean(photoUrl) },
        business: { name: business.name, category: business.category, address: business.address, city: business.city, province: business.province, ownerName: business.ownerName, phone: business.phone, email: business.email, isDemo: business.isDemo },
        impacts,
      });
      if (r.grokError) toast.warning("Grok unavailable — used the standard template", { description: r.grokError });
      if (kind === "follow_up") {
        setFollowUp(r.content);
      } else {
        const report: ComplaintReport = { content: r.content, generatedBy: r.generatedBy, model: r.model, generatedAt: nowIso() };
        updateIncident(incident.id, { complaintReport: report, status: incident.status === "draft" ? "pending_submission" : incident.status }, `Complaint report prepared (${r.generatedBy === "grok" ? "Grok" : "template"}) — not submitted`, "guardian_ai");
        toast.success("Complaint report prepared", { description: "Copy or download it, lodge it with the municipality, then record the reference number." });
      }
    } catch (e) {
      toast.error("Could not prepare the report", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setGenerating(null);
    }
  };

  useEffect(() => {
    if (incident && params.get("prepare") === "1" && !incident.complaintReport && !autoPrepared.current) {
      autoPrepared.current = true;
      void generate("complaint");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incident?.id]);

  if (!incident) {
    return <EmptyState icon={FileText} title="Incident not found" description="It may have been deleted, or the demo data was reset." action={<Button asChild size="sm"><Link href="/incidents">Back to incidents</Link></Button>} />;
  }

  const stepIndex = INCIDENT_STATUSES.indexOf(incident.status);
  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
    toast.success("Copied to clipboard");
  };

  const saveStatus = () => {
    const ref = reference.trim();
    if (ref && !/^[A-Za-z0-9\-/ ]{3,40}$/.test(ref)) return toast.error("Reference numbers may contain letters, digits, dashes and slashes (3–40 characters).");
    updateIncident(
      incident.id,
      { status: nextStatus, ...(ref ? { municipalReference: ref, referenceSource: "owner_supplied" as const } : {}) },
      `Marked as ${INCIDENT_STATUS_LABEL[nextStatus].toLowerCase()}${ref ? ` — reference ${ref} supplied by owner` : ""}`,
    );
    toast.success(`Status updated to ${INCIDENT_STATUS_LABEL[nextStatus]}`);
    setStatusOpen(false);
    setReference("");
  };

  const del = async () => {
    if (await confirm("Delete incident?", "This removes the incident, its photo and complaint report. Saved impact estimates are kept.", "Delete")) {
      remove("incidents", incident.id);
      toast.success("Incident deleted");
      router.push("/incidents");
    }
  };

  return (
    <div>
      <Link href="/incidents" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-navy-900">
        <ArrowLeft className="h-3.5 w-3.5" /> Incidents
      </Link>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="navy">{INCIDENT_TYPE_LABEL[incident.type]}</Badge>
            <SeverityBadge severity={incident.severity} />
            <IncidentStatusBadge status={incident.status} />
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-navy-900">{incident.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{incident.location} · started {formatDateTime(incident.occurredAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => { setNextStatus(INCIDENT_STATUSES[Math.min(stepIndex + 1, 4)]); setReference(incident.municipalReference ?? ""); setStatusOpen(true); }}>Update status</Button>
          <Button variant="ghost" onClick={del} aria-label="Delete incident"><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>

      {/* Status tracker */}
      <Card className="mb-6">
        <CardContent>
          <ol className="grid grid-cols-5 gap-1" aria-label="Status progress">
            {INCIDENT_STATUSES.map((s, i) => (
              <li key={s} className="flex flex-col items-center text-center">
                <div className="flex w-full items-center">
                  <span className={cn("h-0.5 flex-1", i === 0 ? "bg-transparent" : i <= stepIndex ? "bg-brand-500" : "bg-navy-100")} />
                  <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold", i < stepIndex ? "bg-brand-500 text-white" : i === stepIndex ? "bg-navy-900 text-brand-400 ring-4 ring-brand-100" : "bg-navy-100 text-navy-400")} aria-current={i === stepIndex ? "step" : undefined}>
                    {i < stepIndex ? <Check className="h-4 w-4" /> : i + 1}
                  </span>
                  <span className={cn("h-0.5 flex-1", i === 4 ? "bg-transparent" : i < stepIndex ? "bg-brand-500" : "bg-navy-100")} />
                </div>
                <span className={cn("mt-1.5 text-[10px] font-semibold sm:text-xs", i === stepIndex ? "text-navy-900" : "text-slate-500")}>{INCIDENT_STATUS_LABEL[s]}</span>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-navy-50 px-3 py-2 text-xs">
            <span className="font-semibold text-navy-800">Municipal reference:</span>
            {incident.municipalReference ? (
              <>
                <span className="font-mono font-semibold">{incident.municipalReference}</span>
                <Badge tone={incident.referenceSource === "verified_integration" ? "teal" : "neutral"}>{incident.referenceSource === "verified_integration" ? "Verified" : "Supplied by you · not verified"}</Badge>
              </>
            ) : (
              <span className="text-slate-500">None recorded. Add it when the municipality gives you one.</span>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-navy-800">{incident.description}</p>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div><dt className="text-xs text-slate-500">Duration</dt><dd className="font-semibold">{incident.durationHours ? `${incident.durationHours} hours` : "Not recorded / ongoing"}</dd></div>
                <div><dt className="text-xs text-slate-500">Reported</dt><dd className="font-semibold">{formatDateTime(incident.createdAt)}</dd></div>
                <div><dt className="text-xs text-slate-500">Resolved</dt><dd className="font-semibold">{incident.resolvedAt ? formatDateTime(incident.resolvedAt) : "—"}</dd></div>
              </dl>
              {incident.affectedActivities.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {incident.affectedActivities.map((a) => <Badge key={a} tone="neutral">{a}</Badge>)}
                </div>
              )}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-navy-700">Photograph</p>
                {incident.photoUrl ? (
                  <div className="relative">
                    <Image src={incident.photoUrl} alt={`Photo of ${incident.title}`} width={900} height={500} unoptimized className="max-h-80 w-full rounded-xl object-cover" />
                    <button onClick={() => updateIncident(incident.id, { photoUrl: undefined }, "Photo removed")} className="absolute right-2 top-2 rounded-lg bg-navy-900/80 px-2 py-1 text-xs font-semibold text-white">Remove</button>
                  </div>
                ) : (
                  <PhotoUpload onChange={(url) => url && updateIncident(incident.id, { photoUrl: url }, "Photo added")} sampleUrl="/demo/sample-pothole.jpg" />
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-col sm:flex-row">
              <div className="flex-1">
                <CardTitle className="flex items-center gap-2"><FileText className="h-4 w-4 text-brand-600" /> Complaint report</CardTitle>
                <CardDescription>A structured complaint you can lodge with the municipality</CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                {incident.complaintReport && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => copy(incident.complaintReport!.content)}>{copied ? <Check className="h-3.5 w-3.5" /> : <ClipboardCopy className="h-3.5 w-3.5" />} Copy</Button>
                    <Button size="sm" variant="secondary" onClick={() => downloadText(`complaint-${slugify(incident.title)}.md`, incident.complaintReport!.content)}><Download className="h-3.5 w-3.5" /> Download</Button>
                  </>
                )}
                <Button size="sm" onClick={() => generate("complaint")} loading={generating === "complaint"}>
                  {incident.complaintReport ? <><RefreshCw className="h-3.5 w-3.5" /> Regenerate</> : "Prepare complaint"}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {incident.complaintReport ? (
                <>
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px]">
                    <Badge tone="orange">Prepared — not submitted</Badge>
                    <span className="text-slate-500">
                      {incident.complaintReport.generatedBy === "grok" ? `Written by Grok${incident.complaintReport.model ? ` (${incident.complaintReport.model})` : ""}` : "Standard template (Grok not configured)"} · {formatDateTime(incident.complaintReport.generatedAt)}
                    </span>
                  </div>
                  <div className="max-h-[480px] overflow-y-auto rounded-xl border border-navy-100 bg-canvas p-4">
                    <Markdown>{incident.complaintReport.content}</Markdown>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">
                    No municipal submission integration is connected, so this report has <strong>not</strong> been sent. Lodge it via your municipality&apos;s official channel, then use <em>Update status</em> to mark it submitted and record the reference number.
                  </p>
                </>
              ) : generating === "complaint" ? (
                <div className="space-y-2" role="status"><div className="h-4 w-2/3 animate-pulse rounded bg-navy-100" /><div className="h-4 w-full animate-pulse rounded bg-navy-100" /><div className="h-4 w-5/6 animate-pulse rounded bg-navy-100" /><p className="text-xs text-slate-500">Preparing your complaint…</p></div>
              ) : (
                <p className="text-sm text-slate-500">No report yet. Guardian AI will turn your incident details, photo and estimated losses into a formal complaint.</p>
              )}
              {(incident.status === "submitted" || incident.status === "acknowledged") && (
                <div className="mt-4 border-t border-navy-50 pt-4">
                  <Button size="sm" variant="navy" onClick={() => generate("follow_up")} loading={generating === "follow_up"}><BotMessageSquare className="h-3.5 w-3.5" /> Draft follow-up message</Button>
                  {followUp && (
                    <div className="mt-3 rounded-xl border border-navy-100 p-4">
                      <Markdown>{followUp}</Markdown>
                      <Button size="sm" variant="secondary" className="mt-3" onClick={() => copy(followUp)}><ClipboardCopy className="h-3.5 w-3.5" /> Copy follow-up</Button>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2"><Calculator className="h-4 w-4 text-red-500" /> Financial impact</CardTitle>
                <CardDescription>Estimated, not verified</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {impacts.length ? (
                <>
                  <p className="tabular text-2xl font-bold text-navy-900">{formatZAR(totalLoss)}</p>
                  <ul className="mt-3 space-y-1.5 text-xs">
                    {impacts.map((r) => (
                      <li key={r.id} className="flex justify-between rounded-lg bg-navy-50 px-2.5 py-1.5">
                        <span>{r.durationHours} h · stock {formatZAR(r.damagedStock, { whole: true })}</span>
                        <span className="tabular font-semibold">{formatZAR(r.totalImpact)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="text-sm text-slate-500">No estimate saved for this incident.</p>
              )}
              <Button asChild size="sm" variant="secondary" className="mt-3 w-full">
                <Link href={`/impact?incident=${incident.id}`}>Calculate business losses</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Lightbulb className="h-4 w-4 text-brand-600" /> Guardian recommendations</CardTitle></CardHeader>
            <CardContent>
              <ul className="space-y-2 text-xs text-navy-800">
                {INCIDENT_TIPS[incident.type].map((t) => (
                  <li key={t} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />{t}</li>
                ))}
              </ul>
              <Button asChild size="sm" variant="secondary" className="mt-3 w-full">
                <Link href={`/guardian?q=${encodeURIComponent(`What should I do next about "${incident.title}"?`)}`}><BotMessageSquare className="h-3.5 w-3.5" /> Ask Guardian about this</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><History className="h-4 w-4 text-navy-500" /> Timeline</CardTitle></CardHeader>
            <CardContent>
              <ol className="relative space-y-4 border-l-2 border-navy-100 pl-4">
                {timeline.map((a) => (
                  <li key={a.id} className="relative">
                    <span className={cn("absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white", a.actor === "guardian_ai" ? "bg-brand-500" : a.action === "status_changed" ? "bg-navy-900" : "bg-navy-300")} />
                    <p className="text-xs font-medium text-navy-900">{a.description}</p>
                    <p className="text-[11px] text-slate-500">{formatDateTime(a.createdAt)} · {a.actor === "guardian_ai" ? "Guardian AI" : a.actor === "system" ? "System" : "You"}</p>
                  </li>
                ))}
                {!timeline.length && <li className="text-xs text-slate-500">No activity recorded.</li>}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={statusOpen} onClose={() => setStatusOpen(false)} title="Update incident status" description="Record what has happened with this complaint.">
        <div className="space-y-4">
          <Field label="New status" htmlFor="st">
            <Select id="st" value={nextStatus} onChange={(e) => setNextStatus(e.target.value as IncidentStatus)}>
              {INCIDENT_STATUSES.map((s) => <option key={s} value={s}>{INCIDENT_STATUS_LABEL[s]}</option>)}
            </Select>
          </Field>
          {(nextStatus === "submitted" || nextStatus === "acknowledged" || nextStatus === "resolved") && (
            <Field label="Municipal reference number" htmlFor="ref" optional hint="Only enter a reference the municipality actually gave you. It will be marked as supplied by you.">
              <Input id="ref" value={reference} onChange={(e) => setReference(e.target.value)} className="font-mono" placeholder="e.g. 123456789" maxLength={40} />
            </Field>
          )}
          {nextStatus === "submitted" && (
            <SimulationNotice>SME Utility Guardian has no municipal submission integration. Only mark this as submitted after you have lodged the complaint yourself.</SimulationNotice>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setStatusOpen(false)}>Cancel</Button>
            <Button onClick={saveStatus}>Save status</Button>
          </div>
        </div>
      </Dialog>
      {node}
    </div>
  );
}

export default function IncidentDetailPage() {
  return (
    <Suspense>
      <IncidentDetail />
    </Suspense>
  );
}
