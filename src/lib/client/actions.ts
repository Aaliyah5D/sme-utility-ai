"use client";

import { toast } from "sonner";
import { INCIDENT_TYPE_LABEL } from "../labels";
import type { GuardianStore } from "../store/store";
import type { ElectricityTransaction, ImpactRecord, Incident, Proposal, UtilityBill } from "../types";
import { formatZAR, newId, nowIso } from "../utils";

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok && !(json as { status?: string }).status) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json;
}

export interface PurchaseResponse {
  mode: "live" | "simulation";
  status: "processing" | "successful" | "failed";
  providerReference?: string;
  simulationReference?: string;
  estimatedUnitsKwh?: number;
  failureReason?: string;
  message: string;
}

/** Create a purchase request that waits for the owner's explicit confirmation. */
export function preparePurchase(store: GuardianStore, meterNumber: string, amount: number, source: ElectricityTransaction["source"], mode: ElectricityTransaction["mode"]): ElectricityTransaction {
  const tx: ElectricityTransaction = {
    id: newId(),
    meterNumber,
    amount,
    status: "pending_confirmation",
    mode,
    source,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  store.upsert("transactions", tx);
  store.log({ entityType: "transaction", entityId: tx.id, action: "prepared", description: `Purchase of ${formatZAR(amount)} prepared for meter ${meterNumber} — awaiting confirmation`, actor: source === "guardian_ai" ? "guardian_ai" : "owner" });
  return tx;
}

/** Owner confirmed: submit to the API (SIMcloud or simulation) and record the outcome. */
export async function confirmPurchase(store: GuardianStore, tx: ElectricityTransaction): Promise<ElectricityTransaction> {
  const processing: ElectricityTransaction = { ...tx, status: "processing", updatedAt: nowIso() };
  store.upsert("transactions", processing);
  try {
    const r = await postJson<PurchaseResponse>("/api/electricity/purchase", { meterNumber: tx.meterNumber, amount: tx.amount, transactionId: tx.id, confirmed: true });
    const done: ElectricityTransaction = {
      ...processing,
      status: r.status,
      mode: r.mode,
      providerReference: r.mode === "live" ? r.providerReference : undefined,
      simulationReference: r.mode === "simulation" ? r.simulationReference : undefined,
      estimatedUnitsKwh: r.estimatedUnitsKwh,
      failureReason: r.failureReason,
      updatedAt: nowIso(),
    };
    store.upsert("transactions", done);
    store.log({ entityType: "transaction", entityId: tx.id, action: r.status, description: `${r.mode === "simulation" ? "Simulated purchase" : "Purchase"} ${r.status}: ${formatZAR(tx.amount)} for meter ${tx.meterNumber}${r.failureReason ? ` — ${r.failureReason}` : ""}`, actor: "system" });
    if (r.status === "successful") toast.success(r.mode === "simulation" ? "Simulated purchase completed" : "Purchase successful", { description: r.message });
    else if (r.status === "failed") toast.error("Purchase failed", { description: r.failureReason ?? r.message });
    else toast.info("Purchase processing", { description: r.message });
    return done;
  } catch (e) {
    const failed: ElectricityTransaction = { ...processing, status: "failed", failureReason: e instanceof Error ? e.message : "Request failed", updatedAt: nowIso() };
    store.upsert("transactions", failed);
    toast.error("Purchase failed", { description: failed.failureReason });
    return failed;
  }
}

export function cancelPurchase(store: GuardianStore, tx: ElectricityTransaction) {
  store.upsert("transactions", { ...tx, status: "cancelled", updatedAt: nowIso() });
  store.log({ entityType: "transaction", entityId: tx.id, action: "cancelled", description: `Purchase of ${formatZAR(tx.amount)} cancelled by owner`, actor: "owner" });
}

export function createIncident(store: GuardianStore, data: Omit<Incident, "id" | "createdAt" | "updatedAt">, actor: "owner" | "guardian_ai" = "owner"): Incident {
  const inc: Incident = { ...data, id: newId(), createdAt: nowIso(), updatedAt: nowIso() };
  store.upsert("incidents", inc);
  store.log({ entityType: "incident", entityId: inc.id, incidentId: inc.id, action: "created", description: `${INCIDENT_TYPE_LABEL[inc.type]} recorded${actor === "guardian_ai" ? " via Guardian AI" : ""} (${inc.status.replace("_", " ")})`, actor });
  return inc;
}

export function saveImpact(store: GuardianStore, rec: Omit<ImpactRecord, "id" | "createdAt">, actor: "owner" | "guardian_ai" = "owner"): ImpactRecord {
  const r: ImpactRecord = { ...rec, id: newId(), createdAt: nowIso() };
  store.upsert("impacts", r);
  store.log({ entityType: "impact", entityId: r.id, incidentId: r.incidentId, action: "impact_saved", description: `Estimated impact of ${formatZAR(r.totalImpact)} saved`, actor });
  return r;
}

/** Apply a Guardian AI proposal after the owner confirms it. Returns the created entity id. */
export async function applyProposal(store: GuardianStore, p: Proposal): Promise<string | undefined> {
  const d = p.payload;
  switch (p.kind) {
    case "electricity_purchase": {
      const tx = preparePurchase(store, String(d.meterNumber), Number(d.amount), "guardian_ai", d.mode === "live" ? "live" : "simulation");
      const done = await confirmPurchase(store, tx);
      return done.id;
    }
    case "incident_report": {
      const inc = createIncident(
        store,
        {
          type: d.type as Incident["type"],
          title: String(d.title),
          location: String(d.location),
          description: String(d.description),
          severity: d.severity as Incident["severity"],
          durationHours: Number(d.durationHours) || 0,
          affectedActivities: (d.affectedActivities as string[]) ?? [],
          occurredAt: String(d.occurredAt ?? nowIso()),
          status: "draft",
        },
        "guardian_ai",
      );
      toast.success("Incident saved as draft", { description: "Open it to add a photo and prepare the complaint." });
      return inc.id;
    }
    case "utility_bill": {
      const bill: UtilityBill = {
        id: newId(),
        utilityType: d.utilityType as UtilityBill["utilityType"],
        provider: String(d.provider ?? ""),
        accountNumber: String(d.accountNumber),
        amount: Number(d.amount),
        dueDate: String(d.dueDate),
        periodStart: String(d.periodStart),
        periodEnd: String(d.periodEnd),
        status: "unpaid",
        notes: d.notes ? String(d.notes) : undefined,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      store.upsert("bills", bill);
      store.log({ entityType: "bill", entityId: bill.id, action: "created", description: `Bill of ${formatZAR(bill.amount)} recorded via Guardian AI`, actor: "guardian_ai" });
      toast.success("Bill recorded");
      return bill.id;
    }
    case "impact_record": {
      const r = saveImpact(
        store,
        {
          incidentId: d.incidentId ? String(d.incidentId) : undefined,
          disruptionType: d.disruptionType as ImpactRecord["disruptionType"],
          durationHours: Number(d.durationHours),
          hourlyRevenue: Number(d.hourlyRevenue),
          missedSales: Number(d.missedSales) || 0,
          missedSalesOverlap: Boolean(d.missedSalesOverlap),
          damagedStock: Number(d.damagedStock) || 0,
          additionalExpenses: Number(d.additionalExpenses) || 0,
          otherLosses: Number(d.otherLosses) || 0,
          revenueLoss: Number(d.revenueLoss),
          totalImpact: Number(d.totalImpact),
          notes: d.notes ? String(d.notes) : undefined,
        },
        "guardian_ai",
      );
      toast.success("Estimated impact saved");
      return r.id;
    }
  }
}
