"use client";

import { Donut, LegendList, StackedBars } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BillStatusBadge, IncidentStatusBadge, SeverityBadge } from "@/components/ui/status";
import { computeStats, monthlySpend } from "@/lib/engine/derive";
import { buildRecommendations } from "@/lib/engine/recommendations";
import { INCIDENT_TYPE_LABEL, UTILITY_TYPE_LABEL } from "@/lib/labels";
import { useGuardian } from "@/lib/store/store";
import { cn, dueLabel, formatDate, formatZAR, relativeTime } from "@/lib/utils";
import {
  AlertTriangle,
  ArrowRight,
  BotMessageSquare,
  CalendarClock,
  Calculator,
  CheckCircle2,
  Lightbulb,
  Receipt,
  ShieldAlert,
  Siren,
  TrendingDown,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

function Stat({ label, value, sub, icon: Icon, tone = "teal", href }: { label: string; value: string; sub: string; icon: LucideIcon; tone?: "teal" | "orange" | "red" | "navy"; href: string }) {
  const toneCls = { teal: "bg-brand-100 text-brand-700", orange: "bg-amber-100 text-amber-700", red: "bg-red-100 text-red-600", navy: "bg-navy-100 text-navy-700" }[tone];
  return (
    <Link href={href} className="group rounded-2xl border border-navy-100/80 bg-white p-4 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lift">
      <div className="flex items-start justify-between">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", toneCls)}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
      </div>
      <p className="tabular mt-2 text-xl font-bold tracking-tight text-navy-900 sm:text-2xl">{value}</p>
      <p className="mt-0.5 text-[11px] text-slate-500">{sub}</p>
    </Link>
  );
}

const QUICK = [
  { href: "/electricity?buy=1", label: "Buy electricity", icon: Zap },
  { href: "/incidents?new=1", label: "Report an incident", icon: Siren },
  { href: "/bills?new=1", label: "Record a utility bill", icon: Receipt },
  { href: "/impact", label: "Calculate business losses", icon: Calculator },
  { href: "/guardian", label: "Ask the AI Guardian", icon: BotMessageSquare },
];

export default function DashboardPage() {
  const { state, business } = useGuardian();
  const stats = useMemo(() => computeStats(state), [state]);
  const months = useMemo(() => monthlySpend(state, 6), [state]);
  const recs = useMemo(() => buildRecommendations(state).slice(0, 3), [state]);

  // Max three slices (validated palette): the two largest utilities plus "Other".
  const byType = (["electricity", "water", "sanitation", "rates", "other"] as const)
    .map((t) => ({ name: UTILITY_TYPE_LABEL[t], value: state.bills.filter((b) => b.utilityType === t).reduce((s, b) => s + b.amount, 0) }))
    .filter((d) => d.value > 0)
    .sort((x, y) => y.value - x.value);
  const outstandingByType =
    byType.length <= 3 ? byType : [...byType.slice(0, 2), { name: `Other (${byType.slice(2).map((d) => d.name.toLowerCase()).join(", ")})`, value: byType.slice(2).reduce((s, d) => s + d.value, 0) }];
  const billed6m = months.reduce((s, m) => s + m.electricityBills + m.waterBills + m.otherBills, 0);
  const recentIncidents = [...state.incidents].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, 4);
  const os = stats.operationalStatus;
  const firstName = business.ownerName.replace(/\(.*\)/, "").trim().split(/\s+/)[0];

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-navy-900 p-6 text-white shadow-lift sm:p-8">
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-brand-500/20 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 right-40 h-56 w-56 rounded-full bg-sky-500/10 blur-3xl" aria-hidden />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm text-navy-300">Sawubona, {firstName} 👋</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Here&apos;s how {business.name} is doing today</h1>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold",
                  os.level === "at_risk" ? "bg-critical/15 text-red-300 ring-1 ring-critical/40" : os.level === "attention" ? "bg-alert/15 text-amber-300 ring-1 ring-alert/40" : "bg-brand-500/15 text-brand-300 ring-1 ring-brand-500/40",
                )}
              >
                {os.level === "clear" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                Operational status: {os.label}
              </span>
              {os.reasons.map((r) => (
                <span key={r} className="rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-navy-200 ring-1 ring-white/10">
                  {r}
                </span>
              ))}
            </div>
          </div>
          <Link href="/guardian" className="group inline-flex items-center gap-3 self-start rounded-2xl bg-white/5 p-3 pr-4 ring-1 ring-white/10 transition hover:bg-white/10 lg:self-auto">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-white">
              <BotMessageSquare className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-semibold">Ask Guardian AI</span>
              <span className="block text-[11px] text-navy-300">&ldquo;Which of my bills are overdue?&rdquo;</span>
            </span>
            <ArrowRight className="h-4 w-4 text-navy-300 transition group-hover:translate-x-0.5" />
          </Link>
        </div>
      </section>

      {/* KPI tiles */}
      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Electricity spend" value={formatZAR(stats.electricitySpend6m, { whole: true })} sub="Last 6 months · prepaid + bills" icon={Zap} href="/electricity" />
        <Stat label="Outstanding bills" value={formatZAR(stats.outstandingTotal, { whole: true })} sub={`${stats.outstandingCount} unpaid · ${stats.overdueCount} overdue`} icon={Wallet} tone={stats.overdueCount ? "red" : "navy"} href="/bills" />
        <Stat label="Upcoming deadlines" value={String(stats.upcomingDeadlines.length)} sub="Unpaid, due within 14 days" icon={CalendarClock} tone={stats.upcomingDeadlines.length ? "orange" : "navy"} href="/bills" />
        <Stat label="Active incidents" value={String(stats.activeIncidents.length)} sub="Not yet resolved" icon={Siren} tone={stats.activeIncidents.length ? "orange" : "teal"} href="/history?status=open" />
        <Stat label="Estimated losses" value={formatZAR(stats.estimatedLosses30d, { whole: true })} sub={`Last 30 days · ${formatZAR(stats.estimatedLossesTotal, { whole: true })} all time`} icon={TrendingDown} tone="red" href="/impact" />
        <Stat label="Unresolved complaints" value={String(stats.unresolvedComplaints.length)} sub="Submitted, awaiting municipality" icon={AlertTriangle} tone={stats.unresolvedComplaints.length ? "orange" : "teal"} href="/history?status=open" />
      </section>

      {/* Quick actions */}
      <section aria-label="Quick actions">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {QUICK.map((q) => (
            <Link key={q.href} href={q.href} className="group flex items-center gap-3 rounded-2xl border border-navy-100/80 bg-white px-4 py-3 text-sm font-semibold text-navy-800 shadow-card transition hover:border-brand-300 hover:bg-brand-50">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-brand-400 transition group-hover:bg-brand-500 group-hover:text-white">
                <q.icon className="h-4 w-4" aria-hidden />
              </span>
              <span className="leading-tight">{q.label}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Electricity expenditure</CardTitle>
              <CardDescription>Prepaid purchases and municipal electricity bills, last 6 months{business.isDemo ? " · demo data" : ""}</CardDescription>
            </div>
            <Badge tone="teal">{formatZAR(stats.electricitySpend6m, { whole: true })}</Badge>
          </CardHeader>
          <CardContent>
            <StackedBars
              data={months.map((m) => ({ label: m.label, prepaid: m.prepaid, electricityBills: m.electricityBills }))}
              series={[
                { key: "prepaid", name: "Prepaid purchases" },
                { key: "electricityBills", name: "Electricity bills" },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Billing overview</CardTitle>
              <CardDescription>Bills recorded by utility (all periods)</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Donut data={outstandingByType} centerValue={formatZAR(outstandingByType.reduce((s, d) => s + d.value, 0), { whole: true })} centerLabel="total billed" height={190} />
            <LegendList items={outstandingByType.map((d) => ({ name: d.name, value: formatZAR(d.value, { whole: true }) }))} />
            <p className="text-[11px] text-slate-500">Billed in the last 6 months: {formatZAR(billed6m, { whole: true })}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Upcoming payment reminders</CardTitle>
              <CardDescription>Unpaid bills due within 14 days, and overdue bills</CardDescription>
            </div>
            <Link href="/bills" className="text-xs font-semibold text-brand-700 hover:underline">All bills</Link>
          </CardHeader>
          <CardContent>
            {stats.upcomingDeadlines.length === 0 ? (
              <p className="flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-3 text-sm text-brand-800"><CheckCircle2 className="h-4 w-4" /> Nothing due in the next 14 days.</p>
            ) : (
              <ul className="space-y-2">
                {stats.upcomingDeadlines.map((b) => (
                  <li key={b.id} className="flex items-center gap-3 rounded-xl border border-navy-50 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-navy-900">{UTILITY_TYPE_LABEL[b.utilityType]}</p>
                      <p className="truncate text-[11px] text-slate-500">{dueLabel(b.dueDate)} · {formatDate(b.dueDate)}</p>
                    </div>
                    <div className="text-right">
                      <p className="tabular text-sm font-bold">{formatZAR(b.amount)}</p>
                      <BillStatusBadge bill={b} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent incidents</CardTitle>
              <CardDescription>Latest municipal disruptions recorded</CardDescription>
            </div>
            <Link href="/history" className="text-xs font-semibold text-brand-700 hover:underline">History</Link>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {recentIncidents.map((i) => (
                <li key={i.id}>
                  <Link href={`/incidents/${i.id}`} className="block rounded-xl border border-navy-50 px-3 py-2.5 transition hover:border-brand-200 hover:bg-brand-50/40">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-navy-900">{i.title}</p>
                      <SeverityBadge severity={i.severity} />
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <p className="text-[11px] text-slate-500">{INCIDENT_TYPE_LABEL[i.type]} · {relativeTime(i.occurredAt)}</p>
                      <IncidentStatusBadge status={i.status} />
                    </div>
                  </Link>
                </li>
              ))}
              {!recentIncidents.length && <p className="text-sm text-slate-500">No incidents recorded yet.</p>}
            </ul>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-b from-white to-brand-50/50">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2"><Lightbulb className="h-4 w-4 text-brand-600" /> Guardian recommendations</CardTitle>
              <CardDescription>Grounded in your recorded data</CardDescription>
            </div>
            <Link href="/recommendations" className="text-xs font-semibold text-brand-700 hover:underline">See all</Link>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2.5">
              {recs.map((r) => (
                <li key={r.id} className="rounded-xl bg-white px-3 py-2.5 ring-1 ring-navy-100/70">
                  <div className="flex items-start gap-2">
                    <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", r.priority === "critical" ? "bg-critical" : r.priority === "high" ? "bg-alert" : r.priority === "medium" ? "bg-sky-500" : "bg-navy-300")} aria-hidden />
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold leading-snug text-navy-900">{r.title}</p>
                      {r.action && (
                        <Link href={r.action.href} className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline">
                          {r.action.label} <ArrowRight className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              ))}
              {!recs.length && <p className="text-sm text-slate-500">No recommendations right now — all clear.</p>}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
