"use client";

import { StackedBars } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, useConfirm } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { EmptyState, PageHeader, SimulationNotice, Tabs } from "@/components/ui/misc";
import { TransactionStatusBadge } from "@/components/ui/status";
import { cancelPurchase, confirmPurchase, postJson, preparePurchase } from "@/lib/client/actions";
import { useIntegrations } from "@/lib/client/use-integrations";
import { monthlySpend } from "@/lib/engine/derive";
import { useGuardian } from "@/lib/store/store";
import type { ElectricityTransaction, Meter, TransactionStatus } from "@/lib/types";
import { cn, formatDateTime, formatZAR, newId, nowIso } from "@/lib/utils";
import { BadgeCheck, CircleAlert, Gauge, Plus, ShieldCheck, Trash2, Zap } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

interface ValidationResponse {
  mode: "live" | "simulation";
  valid: boolean;
  supported: boolean;
  supportInfo: string;
  provider?: string;
}

const meterSchema = z.object({
  meterNumber: z.string().trim().regex(/^[A-Za-z0-9-]{6,24}$/, "6–24 letters, digits or dashes"),
  label: z.string().trim().min(2, "Give the meter a name").max(60),
  provider: z.string().trim().max(80),
});

const AMOUNTS = [100, 200, 500, 1000];

function ElectricityInner() {
  const store = useGuardian();
  const { state, business, upsert, remove, log } = store;
  const params = useSearchParams();
  const { data: integrations } = useIntegrations();
  const live = integrations?.simcloud.status === "connected";
  const { confirm, node } = useConfirm();

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ meterNumber: "", label: "", provider: "" });
  const [formErr, setFormErr] = useState<Record<string, string>>({});
  const [validating, setValidating] = useState<string | null>(null);
  const [meterId, setMeterId] = useState(state.meters.find((m) => m.validation === "valid")?.id ?? state.meters[0]?.id ?? "");
  const [amount, setAmount] = useState(params.get("buy") ? "500" : "");
  const [amountErr, setAmountErr] = useState("");
  const [confirmTx, setConfirmTx] = useState<ElectricityTransaction | null>(null);
  const [processing, setProcessing] = useState(false);
  const [filter, setFilter] = useState<"all" | TransactionStatus>("all");
  const amountRef = useRef<HTMLInputElement>(null);

  const txs = useMemo(() => [...state.transactions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [state.transactions]);
  const pending = txs.filter((t) => t.status === "pending_confirmation");
  const shown = filter === "all" ? txs : txs.filter((t) => t.status === filter);
  const months = useMemo(() => monthlySpend(state, 6), [state]);
  const successTotal = txs.filter((t) => t.status === "successful").reduce((s, t) => s + t.amount, 0);

  const validate = async (m: Meter) => {
    setValidating(m.id);
    try {
      const r = await postJson<ValidationResponse>("/api/electricity/validate", { meterNumber: m.meterNumber });
      const ok = r.valid && r.supported;
      upsert("meters", { ...m, validation: ok ? "valid" : "invalid", validationMode: r.mode, supportInfo: r.supportInfo, provider: r.provider ?? m.provider, lastValidatedAt: nowIso() });
      log({ entityType: "meter", entityId: m.id, action: "validated", description: `Meter ${m.meterNumber} ${ok ? "validated" : "failed validation"} (${r.mode})`, actor: "system" });
      if (ok) toast.success(`Meter ${m.meterNumber} is supported`, { description: r.mode === "simulation" ? "Simulation mode — no real lookup performed." : r.supportInfo });
      else toast.error(`Meter ${m.meterNumber} can't be used`, { description: r.supportInfo });
    } catch (e) {
      toast.error("Validation failed", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setValidating(null);
    }
  };

  const addMeter = (e: React.FormEvent) => {
    e.preventDefault();
    const p = meterSchema.safeParse(form);
    if (!p.success) {
      setFormErr(Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    if (state.meters.some((m) => m.meterNumber.toUpperCase() === p.data.meterNumber.toUpperCase())) {
      setFormErr({ meterNumber: "This meter is already saved" });
      return;
    }
    const m: Meter = { id: newId(), meterNumber: p.data.meterNumber.toUpperCase(), label: p.data.label, provider: p.data.provider || "Municipal prepaid", validation: "unverified", createdAt: nowIso() };
    upsert("meters", m);
    log({ entityType: "meter", entityId: m.id, action: "created", description: `Meter ${m.meterNumber} added`, actor: "owner" });
    setAddOpen(false);
    setForm({ meterNumber: "", label: "", provider: "" });
    setFormErr({});
    setMeterId(m.id);
    void validate(m);
  };

  const prepare = (e: React.FormEvent) => {
    e.preventDefault();
    const meter = state.meters.find((m) => m.id === meterId);
    const value = Number(amount);
    if (!meter) return setAmountErr("Add and select a meter first");
    if (meter.validation === "invalid") return setAmountErr("This meter failed validation — choose another meter");
    if (!Number.isFinite(value) || value < 20 || value > 5000) return setAmountErr("Enter an amount between R20 and R5 000");
    setAmountErr("");
    const tx = preparePurchase(store, meter.meterNumber, Math.round(value * 100) / 100, "owner", live ? "live" : "simulation");
    setAmount("");
    setConfirmTx(tx);
  };

  const doConfirm = async () => {
    if (!confirmTx) return;
    setProcessing(true);
    await confirmPurchase(store, confirmTx);
    setProcessing(false);
    setConfirmTx(null);
  };

  const onRemoveMeter = async (m: Meter) => {
    if (await confirm("Remove meter?", `Meter ${m.meterNumber} will be removed. Its transaction history is kept.`, "Remove")) remove("meters", m.id);
  };

  return (
    <div>
      <PageHeader
        icon={Zap}
        title="Electricity"
        description="Manage prepaid meters, prepare purchases and track every transaction. Purchases always need your explicit confirmation."
        actions={<Button variant="secondary" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add meter</Button>}
      />

      {!live && (
        <SimulationNotice className="mb-6">
          <strong>SIMcloud Electricity API not configured.</strong> Meter validation and purchases run in a realistic simulation: no real money moves and no real tokens are issued. Simulated transactions are always labelled and use <code className="font-mono">SIM-</code> references.
        </SimulationNotice>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Purchase */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <div>
              <CardTitle>Prepare a purchase</CardTitle>
              <CardDescription>Step 1: prepare · Step 2: confirm</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {state.meters.length === 0 ? (
              <EmptyState icon={Gauge} title="No meters yet" description="Add your prepaid meter number to start." action={<Button size="sm" onClick={() => setAddOpen(true)}>Add meter</Button>} />
            ) : (
              <form onSubmit={prepare} className="space-y-4" noValidate>
                <Field label="Meter" htmlFor="meter">
                  <Select id="meter" value={meterId} onChange={(e) => setMeterId(e.target.value)}>
                    {state.meters.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} — {m.meterNumber} {m.validation === "valid" ? "✓" : m.validation === "invalid" ? "✗" : "(unverified)"}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Amount (ZAR)" htmlFor="amount" error={amountErr} hint="Between R20 and R5 000">
                  <Input id="amount" ref={amountRef} inputMode="decimal" type="number" min={20} max={5000} step="10" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 500" aria-invalid={!!amountErr} autoFocus={!!params.get("buy")} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  {AMOUNTS.map((a) => (
                    <button type="button" key={a} onClick={() => setAmount(String(a))} className={cn("rounded-lg border px-3 py-1.5 text-xs font-semibold", amount === String(a) ? "border-brand-500 bg-brand-50 text-brand-800" : "border-navy-100 text-navy-700 hover:bg-navy-50")}>
                      R{a}
                    </button>
                  ))}
                </div>
                <Button type="submit" className="w-full">Prepare purchase</Button>
                <p className="flex items-start gap-1.5 text-[11px] text-slate-500"><ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-brand-600" /> Nothing is bought until you confirm on the next screen.</p>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Meters */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Prepaid meters</CardTitle>
              <CardDescription>Validate meters before buying to avoid failed purchases</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {state.meters.map((m) => (
              <div key={m.id} className="flex flex-col gap-3 rounded-xl border border-navy-100 p-3.5 sm:flex-row sm:items-center">
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", m.validation === "valid" ? "bg-brand-100 text-brand-700" : m.validation === "invalid" ? "bg-red-100 text-red-600" : "bg-navy-100 text-navy-600")}>
                  {m.validation === "invalid" ? <CircleAlert className="h-5 w-5" /> : <Gauge className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-sm font-semibold text-navy-900">{m.meterNumber}</p>
                    <Badge tone={m.validation === "valid" ? "teal" : m.validation === "invalid" ? "red" : "neutral"}>
                      {m.validation === "valid" ? "Supported" : m.validation === "invalid" ? "Not supported" : "Unverified"}
                    </Badge>
                    {m.validationMode === "simulation" && <Badge tone="orange">Simulated check</Badge>}
                    {m.meterNumber === business.electricityMeter && <Badge tone="navy">Primary</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{m.label} · {m.provider}</p>
                  {m.supportInfo && <p className="mt-1 text-[11px] text-slate-500">{m.supportInfo}</p>}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => validate(m)} loading={validating === m.id}><BadgeCheck className="h-3.5 w-3.5" /> Validate</Button>
                  <Button size="sm" variant="ghost" onClick={() => onRemoveMeter(m)} aria-label={`Remove meter ${m.meterNumber}`}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              </div>
            ))}
            {!state.meters.length && <p className="text-sm text-slate-500">No meters saved.</p>}
          </CardContent>
        </Card>
      </div>

      {pending.length > 0 && (
        <Card className="mt-6 border-amber-200 bg-amber-50/40">
          <CardHeader>
            <div>
              <CardTitle>Prepared purchases awaiting confirmation</CardTitle>
              <CardDescription>Nothing has been bought yet</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {pending.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-3 ring-1 ring-amber-200">
                <Zap className="h-5 w-5 text-alert" />
                <div className="flex-1">
                  <p className="text-sm font-semibold">{formatZAR(t.amount)} for meter <span className="font-mono">{t.meterNumber}</span></p>
                  <p className="text-[11px] text-slate-500">Prepared {formatDateTime(t.createdAt)} {t.source === "guardian_ai" ? "by Guardian AI" : ""}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => cancelPurchase(store, t)}>Cancel</Button>
                <Button size="sm" onClick={() => setConfirmTx(t)}>Review & confirm</Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Transaction history</CardTitle>
              <CardDescription>{txs.length} transactions · {formatZAR(successTotal)} successful in total</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <Tabs
              className="mb-4 max-w-full overflow-x-auto"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All", count: txs.length },
                { value: "successful", label: "Successful", count: txs.filter((t) => t.status === "successful").length },
                { value: "pending_confirmation", label: "Pending", count: pending.length },
                { value: "failed", label: "Failed", count: txs.filter((t) => t.status === "failed").length },
                { value: "cancelled", label: "Cancelled", count: txs.filter((t) => t.status === "cancelled").length },
              ]}
            />
            {shown.length === 0 ? (
              <EmptyState icon={Zap} title="No transactions" description="Transactions you prepare will appear here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="border-b border-navy-100 text-left text-xs text-slate-500">
                      <th className="py-2 font-semibold">Date</th>
                      <th className="py-2 font-semibold">Meter</th>
                      <th className="py-2 text-right font-semibold">Amount</th>
                      <th className="py-2 pl-4 font-semibold">Status</th>
                      <th className="py-2 font-semibold">Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.slice(0, 50).map((t) => (
                      <tr key={t.id} className="border-b border-navy-50 align-top">
                        <td className="py-2.5 text-xs text-slate-600">{formatDateTime(t.createdAt)}</td>
                        <td className="py-2.5 font-mono text-xs">{t.meterNumber}</td>
                        <td className="tabular py-2.5 text-right font-semibold">{formatZAR(t.amount)}</td>
                        <td className="py-2.5 pl-4"><TransactionStatusBadge tx={t} />{t.failureReason && <p className="mt-1 text-[11px] text-red-600">{t.failureReason}</p>}</td>
                        <td className="py-2.5 text-xs">
                          {t.providerReference ? <span className="font-mono">{t.providerReference}</span> : t.simulationReference ? <span className="font-mono text-amber-700" title="Simulated reference — not a real token">{t.simulationReference}</span> : <span className="text-slate-400">—</span>}
                          {t.estimatedUnitsKwh && <p className="text-[11px] text-slate-500">≈ {t.estimatedUnitsKwh} kWh {t.mode === "simulation" ? "(simulated tariff)" : ""}</p>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Prepaid spend by month</CardTitle>
              <CardDescription>Successful purchases only</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <StackedBars data={months.map((m) => ({ label: m.label, prepaid: m.prepaid }))} series={[{ key: "prepaid", name: "Prepaid purchases" }]} height={240} />
          </CardContent>
        </Card>
      </div>

      {/* Add meter */}
      <Dialog open={addOpen} onClose={() => setAddOpen(false)} title="Add prepaid meter" description="The number is printed on the meter and on token slips.">
        <form onSubmit={addMeter} className="space-y-4" noValidate>
          <Field label="Meter number" htmlFor="m-num" error={formErr.meterNumber} hint="Try DEMO-METER-001 (supported) or DEMO-METER-FAIL (unsupported) in simulation mode">
            <Input id="m-num" value={form.meterNumber} onChange={(e) => setForm({ ...form, meterNumber: e.target.value })} aria-invalid={!!formErr.meterNumber} className="font-mono" />
          </Field>
          <Field label="Name" htmlFor="m-label" error={formErr.label}>
            <Input id="m-label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="e.g. Main shop meter" aria-invalid={!!formErr.label} />
          </Field>
          <Field label="Provider / municipality" htmlFor="m-prov" optional>
            <Input id="m-prov" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} placeholder="e.g. City Power" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit">Save & validate</Button>
          </div>
        </form>
      </Dialog>

      {/* Confirm purchase */}
      <Dialog open={!!confirmTx} onClose={() => !processing && setConfirmTx(null)} title="Confirm electricity purchase" description="Please check the details carefully.">
        {confirmTx && (
          <div className="space-y-4">
            <dl className="divide-y divide-navy-50 rounded-xl border border-navy-100 text-sm">
              <div className="flex justify-between px-4 py-2.5"><dt className="text-slate-500">Meter</dt><dd className="font-mono font-semibold">{confirmTx.meterNumber}</dd></div>
              <div className="flex justify-between px-4 py-2.5"><dt className="text-slate-500">Amount</dt><dd className="tabular text-lg font-bold">{formatZAR(confirmTx.amount)}</dd></div>
              <div className="flex justify-between px-4 py-2.5"><dt className="text-slate-500">Mode</dt><dd>{confirmTx.mode === "simulation" ? <Badge tone="orange">Simulation</Badge> : <Badge tone="teal">Live · SIMcloud</Badge>}</dd></div>
            </dl>
            {confirmTx.mode === "simulation" ? (
              <SimulationNotice>This is a <strong>simulated</strong> purchase for demonstration. No real money will move and no real electricity token will be issued.</SimulationNotice>
            ) : (
              <p className="rounded-xl bg-red-50 p-3 text-xs text-red-800">This is a <strong>real purchase</strong> and will be charged via your SIMcloud account.</p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => { cancelPurchase(store, confirmTx); setConfirmTx(null); }} disabled={processing}>Cancel purchase</Button>
              <Button onClick={doConfirm} loading={processing}>I confirm — {confirmTx.mode === "simulation" ? "run simulation" : "buy now"}</Button>
            </div>
          </div>
        )}
      </Dialog>
      {node}
    </div>
  );
}

export default function ElectricityPage() {
  return (
    <Suspense>
      <ElectricityInner />
    </Suspense>
  );
}
