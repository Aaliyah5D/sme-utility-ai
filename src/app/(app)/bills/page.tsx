"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, useConfirm } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { BillStatusBadge } from "@/components/ui/status";
import { effectiveBillStatus, isOutstanding } from "@/lib/engine/derive";
import { BILL_STATUS_LABEL, UTILITY_TYPE_LABEL } from "@/lib/labels";
import { useGuardian } from "@/lib/store/store";
import { BILL_STATUSES, UTILITY_TYPES, type BillStatus, type UtilityBill, type UtilityType } from "@/lib/types";
import { cn, daysUntil, dueLabel, formatDate, formatZAR, newId, nowIso, toDateInput } from "@/lib/utils";
import { ArrowDownUp, BellRing, CheckCircle2, Pencil, Plus, Receipt, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");
const billSchema = z
  .object({
    utilityType: z.enum(UTILITY_TYPES),
    provider: z.string().trim().max(80),
    accountNumber: z.string().trim().min(2, "Enter the account number").max(40),
    periodStart: dateStr,
    periodEnd: dateStr,
    amount: z.coerce.number({ message: "Enter an amount" }).positive("Amount must be more than R0").max(10_000_000, "Amount looks too large"),
    dueDate: dateStr,
    status: z.enum(BILL_STATUSES),
    notes: z.string().max(500).optional(),
  })
  .refine((d) => d.periodEnd >= d.periodStart, { path: ["periodEnd"], message: "Period end must be after the start" });

type FormState = Record<keyof z.input<typeof billSchema>, string>;

function blankForm(business: { waterAccount?: string }): FormState {
  const now = new Date();
  return {
    utilityType: "water",
    provider: "",
    accountNumber: business.waterAccount ?? "",
    periodStart: toDateInput(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    periodEnd: toDateInput(new Date(now.getFullYear(), now.getMonth(), 0)),
    amount: "",
    dueDate: toDateInput(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14)),
    status: "unpaid",
    notes: "",
  };
}

function BillsInner() {
  const { state, business, upsert, remove, log } = useGuardian();
  const params = useSearchParams();
  const router = useRouter();
  const { confirm, node } = useConfirm();
  const [typeFilter, setTypeFilter] = useState<"all" | UtilityType>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | BillStatus>((params.get("status") as BillStatus) ?? "all");
  const [sortAsc, setSortAsc] = useState(true);
  const [editing, setEditing] = useState<UtilityBill | null>(null);
  const [open, setOpen] = useState(params.get("new") === "1");
  const [form, setForm] = useState<FormState>(() => blankForm(business));
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});

  const bills = useMemo(() => {
    return state.bills
      .filter((b) => typeFilter === "all" || b.utilityType === typeFilter)
      .filter((b) => statusFilter === "all" || effectiveBillStatus(b) === statusFilter)
      .sort((a, b) => (sortAsc ? a.dueDate.localeCompare(b.dueDate) : b.dueDate.localeCompare(a.dueDate)));
  }, [state.bills, typeFilter, statusFilter, sortAsc]);

  const outstanding = state.bills.filter(isOutstanding);
  const outstandingTotal = outstanding.reduce((s, b) => s + b.amount, 0);
  const overdueTotal = state.bills.filter((b) => effectiveBillStatus(b) === "overdue").reduce((s, b) => s + b.amount, 0);
  const pendingVerification = state.bills.filter((b) => b.status === "pending_verification").reduce((s, b) => s + b.amount, 0);
  const reminders = state.bills
    .filter((b) => {
      const s = effectiveBillStatus(b);
      return s === "overdue" || (s === "unpaid" && daysUntil(b.dueDate) <= state.preferences.reminderDaysBefore);
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const openNew = () => {
    setEditing(null);
    setForm(blankForm(business));
    setErrors({});
    setOpen(true);
  };
  const openEdit = (b: UtilityBill) => {
    setEditing(b);
    setForm({ utilityType: b.utilityType, provider: b.provider, accountNumber: b.accountNumber, periodStart: b.periodStart, periodEnd: b.periodEnd, amount: String(b.amount), dueDate: b.dueDate, status: b.status, notes: b.notes ?? "" });
    setErrors({});
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    if (params.get("new")) router.replace("/bills");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = billSchema.safeParse(form);
    if (!p.success) {
      setErrors(Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    const d = p.data;
    const bill: UtilityBill = {
      id: editing?.id ?? newId(),
      ...d,
      amount: Math.round(d.amount * 100) / 100,
      notes: d.notes || undefined,
      createdAt: editing?.createdAt ?? nowIso(),
      updatedAt: nowIso(),
    };
    upsert("bills", bill);
    log({ entityType: "bill", entityId: bill.id, action: editing ? "updated" : "created", description: `${UTILITY_TYPE_LABEL[bill.utilityType]} bill of ${formatZAR(bill.amount)} ${editing ? "updated" : "recorded"}`, actor: "owner" });
    toast.success(editing ? "Bill updated" : "Bill recorded", { description: `${UTILITY_TYPE_LABEL[bill.utilityType]} · ${formatZAR(bill.amount)} · due ${formatDate(bill.dueDate)}` });
    close();
  };

  const markPaid = (b: UtilityBill) => {
    upsert("bills", { ...b, status: "pending_verification", updatedAt: nowIso() });
    log({ entityType: "bill", entityId: b.id, action: "status_changed", description: `Marked as paid — pending verification against the next statement`, actor: "owner" });
    toast.success("Marked as pending verification", { description: "Confirm it as paid once it reflects on your statement." });
  };

  const del = async (b: UtilityBill) => {
    if (await confirm("Delete this bill?", `${UTILITY_TYPE_LABEL[b.utilityType]} bill of ${formatZAR(b.amount)} due ${formatDate(b.dueDate)} will be permanently deleted.`, "Delete")) {
      remove("bills", b.id);
      toast.success("Bill deleted");
    }
  };

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div>
      <PageHeader
        icon={Receipt}
        title="Utility Bills"
        description="Record municipal bills, track due dates and see what's outstanding. This app tracks bills — it does not process payments."
        actions={<Button onClick={openNew}><Plus className="h-4 w-4" /> Add bill</Button>}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Total outstanding</p><p className="tabular mt-1 text-2xl font-bold">{formatZAR(outstandingTotal)}</p><p className="text-[11px] text-slate-500">{outstanding.length} unpaid bill(s)</p></CardContent></Card>
        <Card className={cn(overdueTotal > 0 && "border-red-200 bg-red-50/40")}><CardContent className="p-4"><p className="text-xs text-slate-500">Overdue</p><p className={cn("tabular mt-1 text-2xl font-bold", overdueTotal > 0 && "text-red-600")}>{formatZAR(overdueTotal)}</p><p className="text-[11px] text-slate-500">Past the due date and unpaid</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Pending verification</p><p className="tabular mt-1 text-2xl font-bold">{formatZAR(pendingVerification)}</p><p className="text-[11px] text-slate-500">Paid, awaiting statement</p></CardContent></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <Card>
          <CardHeader className="flex-col sm:flex-row sm:items-end">
            <div className="flex-1">
              <CardTitle>All bills</CardTitle>
              <CardDescription>{bills.length} shown</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="sr-only" htmlFor="f-type">Filter by utility</label>
              <Select id="f-type" className="h-9 w-auto text-xs" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}>
                <option value="all">All utilities</option>
                {UTILITY_TYPES.map((t) => <option key={t} value={t}>{UTILITY_TYPE_LABEL[t]}</option>)}
              </Select>
              <label className="sr-only" htmlFor="f-status">Filter by status</label>
              <Select id="f-status" className="h-9 w-auto text-xs" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
                <option value="all">All statuses</option>
                {BILL_STATUSES.map((s) => <option key={s} value={s}>{BILL_STATUS_LABEL[s]}</option>)}
              </Select>
              <Button variant="secondary" size="sm" className="h-9" onClick={() => setSortAsc((v) => !v)} aria-label="Toggle sort by due date">
                <ArrowDownUp className="h-3.5 w-3.5" /> Due {sortAsc ? "soonest" : "latest"}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {bills.length === 0 ? (
              <EmptyState icon={Receipt} title={state.bills.length ? "No bills match these filters" : "No bills yet"} description={state.bills.length ? "Try a different utility or status." : "Record your first water or electricity bill to get reminders before it's due."} action={!state.bills.length && <Button size="sm" onClick={openNew}>Add bill</Button>} />
            ) : (
              <ul className="space-y-2">
                {bills.map((b) => {
                  const s = effectiveBillStatus(b);
                  return (
                    <li key={b.id} className={cn("rounded-xl border p-3.5 transition", s === "overdue" ? "border-red-200 bg-red-50/30" : "border-navy-100")}>
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-navy-900">{UTILITY_TYPE_LABEL[b.utilityType]}</p>
                            <BillStatusBadge bill={b} />
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {b.provider || "Provider not set"} · <span className="font-mono">{b.accountNumber}</span> · Period {formatDate(b.periodStart)} – {formatDate(b.periodEnd)}
                          </p>
                          <p className={cn("mt-0.5 text-xs font-medium", s === "overdue" ? "text-red-600" : s === "unpaid" ? "text-amber-700" : "text-slate-500")}>
                            Due {formatDate(b.dueDate)}{s === "unpaid" || s === "overdue" ? ` · ${dueLabel(b.dueDate)}` : ""}
                          </p>
                          {b.notes && <p className="mt-1 text-[11px] italic text-slate-500">{b.notes}</p>}
                        </div>
                        <p className="tabular text-lg font-bold text-navy-900 sm:text-right">{formatZAR(b.amount)}</p>
                        <div className="flex gap-1">
                          {(s === "unpaid" || s === "overdue") && (
                            <Button size="sm" variant="secondary" onClick={() => markPaid(b)} title="I've paid this bill"><CheckCircle2 className="h-3.5 w-3.5" /> Paid</Button>
                          )}
                          {s === "pending_verification" && (
                            <Button size="sm" variant="secondary" onClick={() => { upsert("bills", { ...b, status: "paid", updatedAt: nowIso() }); toast.success("Payment verified"); }}>Verify</Button>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => openEdit(b)} aria-label="Edit bill"><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button size="sm" variant="ghost" onClick={() => del(b)} aria-label="Delete bill"><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2"><BellRing className="h-4 w-4 text-alert" /> Payment reminders</CardTitle>
              <CardDescription>Overdue, or due within {state.preferences.reminderDaysBefore} days</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {reminders.length === 0 ? (
              <p className="text-sm text-slate-500">No reminders right now.</p>
            ) : (
              reminders.map((b) => (
                <div key={b.id} className={cn("rounded-xl px-3 py-2.5 text-xs", effectiveBillStatus(b) === "overdue" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900")}>
                  <p className="font-semibold">{UTILITY_TYPE_LABEL[b.utilityType]} · {formatZAR(b.amount)}</p>
                  <p>{dueLabel(b.dueDate)} ({formatDate(b.dueDate)})</p>
                </div>
              ))
            )}
            <p className="pt-1 text-[11px] text-slate-500">Reminders appear in Notifications automatically. Change timing in Settings.</p>
          </CardContent>
        </Card>
      </div>

      <Dialog open={open} onClose={close} title={editing ? "Edit utility bill" : "Record a utility bill"} description="Enter the details from your municipal statement.">
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Utility type" htmlFor="b-type" error={errors.utilityType}>
            <Select id="b-type" value={form.utilityType} onChange={set("utilityType")}>
              {UTILITY_TYPES.map((t) => <option key={t} value={t}>{UTILITY_TYPE_LABEL[t]}</option>)}
            </Select>
          </Field>
          <Field label="Account number" htmlFor="b-acc" error={errors.accountNumber}>
            <Input id="b-acc" value={form.accountNumber} onChange={set("accountNumber")} className="font-mono" aria-invalid={!!errors.accountNumber} />
          </Field>
          <Field label="Provider / municipality" htmlFor="b-prov" optional className="sm:col-span-2">
            <Input id="b-prov" value={form.provider} onChange={set("provider")} placeholder="e.g. City of Johannesburg" />
          </Field>
          <Field label="Billing period start" htmlFor="b-ps" error={errors.periodStart}>
            <Input id="b-ps" type="date" value={form.periodStart} onChange={set("periodStart")} />
          </Field>
          <Field label="Billing period end" htmlFor="b-pe" error={errors.periodEnd}>
            <Input id="b-pe" type="date" value={form.periodEnd} onChange={set("periodEnd")} aria-invalid={!!errors.periodEnd} />
          </Field>
          <Field label="Invoice amount (ZAR)" htmlFor="b-amt" error={errors.amount}>
            <Input id="b-amt" type="number" inputMode="decimal" step="0.01" min="0" value={form.amount} onChange={set("amount")} aria-invalid={!!errors.amount} />
          </Field>
          <Field label="Due date" htmlFor="b-due" error={errors.dueDate}>
            <Input id="b-due" type="date" value={form.dueDate} onChange={set("dueDate")} />
          </Field>
          <Field label="Payment status" htmlFor="b-status" className="sm:col-span-2" hint="Unpaid bills become overdue automatically after the due date.">
            <Select id="b-status" value={form.status} onChange={set("status")}>
              {BILL_STATUSES.filter((s) => s !== "overdue").map((s) => <option key={s} value={s}>{BILL_STATUS_LABEL[s]}</option>)}
            </Select>
          </Field>
          <Field label="Notes" htmlFor="b-notes" optional className="sm:col-span-2">
            <Textarea id="b-notes" value={form.notes} onChange={set("notes")} maxLength={500} className="min-h-16" />
          </Field>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit">{editing ? "Save changes" : "Record bill"}</Button>
          </div>
        </form>
      </Dialog>
      {node}
    </div>
  );
}

export default function BillsPage() {
  return (
    <Suspense>
      <BillsInner />
    </Suspense>
  );
}
