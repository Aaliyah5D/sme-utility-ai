import type { AppState, BillStatus, ElectricityTransaction, Incident, UtilityBill } from "../types";
import { daysSince, daysUntil, parseDateOnly, round2 } from "../utils";

/** An unpaid bill past its due date is overdue, whatever was stored. */
export function effectiveBillStatus(bill: UtilityBill, now = new Date()): BillStatus {
  if (bill.status === "unpaid" && daysUntil(bill.dueDate, now) < 0) return "overdue";
  return bill.status;
}

export const isOutstanding = (b: UtilityBill) => {
  const s = effectiveBillStatus(b);
  return s === "unpaid" || s === "overdue";
};

export const isUnresolved = (i: Incident) => i.status !== "resolved";
/** A complaint is "lodged" once submitted to the municipality and not yet resolved. */
export const isOpenComplaint = (i: Incident) => i.status === "submitted" || i.status === "acknowledged";

export interface MonthPoint {
  key: string;
  label: string;
  prepaid: number;
  electricityBills: number;
  waterBills: number;
  otherBills: number;
}

export function lastNMonths(n: number, now = new Date()) {
  const out: { key: string; label: string; start: Date; end: Date }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    out.push({
      key: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`,
      label: start.toLocaleString("en-ZA", { month: "short" }),
      start,
      end,
    });
  }
  return out;
}

export function monthlySpend(state: AppState, months = 6): MonthPoint[] {
  return lastNMonths(months).map((m) => {
    const inMonth = (d: Date) => d >= m.start && d < m.end;
    const prepaid = state.transactions
      .filter((t) => t.status === "successful" && inMonth(new Date(t.createdAt)))
      .reduce((s, t) => s + t.amount, 0);
    const billsIn = state.bills.filter((b) => inMonth(parseDateOnly(b.periodEnd)));
    const sum = (f: (b: UtilityBill) => boolean) => billsIn.filter(f).reduce((s, b) => s + b.amount, 0);
    return {
      key: m.key,
      label: m.label,
      prepaid: round2(prepaid),
      electricityBills: round2(sum((b) => b.utilityType === "electricity")),
      waterBills: round2(sum((b) => b.utilityType === "water")),
      otherBills: round2(sum((b) => b.utilityType !== "electricity" && b.utilityType !== "water")),
    };
  });
}

export function successfulPurchases(txs: ElectricityTransaction[]) {
  return txs.filter((t) => t.status === "successful");
}

export interface DashboardStats {
  electricitySpend6m: number;
  prepaidSpend6m: number;
  outstandingTotal: number;
  outstandingCount: number;
  overdueCount: number;
  upcomingDeadlines: UtilityBill[]; // next 14 days, unpaid
  activeIncidents: Incident[];
  unresolvedComplaints: Incident[];
  estimatedLosses30d: number;
  estimatedLossesTotal: number;
  impactCount: number;
  operationalStatus: { level: "clear" | "attention" | "at_risk"; label: string; reasons: string[] };
}

export function computeStats(state: AppState, now = new Date()): DashboardStats {
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const prepaid = state.transactions
    .filter((t) => t.status === "successful" && new Date(t.createdAt) >= sixMonthsAgo)
    .reduce((s, t) => s + t.amount, 0);
  const elecBills = state.bills
    .filter((b) => b.utilityType === "electricity" && parseDateOnly(b.periodEnd) >= sixMonthsAgo)
    .reduce((s, b) => s + b.amount, 0);

  const outstanding = state.bills.filter(isOutstanding);
  const overdue = state.bills.filter((b) => effectiveBillStatus(b, now) === "overdue");
  const upcoming = state.bills
    .filter((b) => effectiveBillStatus(b, now) === "unpaid" && daysUntil(b.dueDate, now) <= 14)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const active = state.incidents.filter(isUnresolved);
  const complaints = state.incidents.filter(isOpenComplaint);
  const losses30 = state.impacts.filter((r) => daysSince(r.createdAt, now) <= 30).reduce((s, r) => s + r.totalImpact, 0);
  const lossesAll = state.impacts.reduce((s, r) => s + r.totalImpact, 0);

  const reasons: string[] = [];
  const severeActive = active.filter((i) => i.severity === "high" || i.severity === "critical");
  if (overdue.length) reasons.push(`${overdue.length} overdue utility bill${overdue.length > 1 ? "s" : ""}`);
  if (severeActive.length) reasons.push(`${severeActive.length} high-priority incident${severeActive.length > 1 ? "s" : ""} unresolved`);
  const mediumActive = active.length - severeActive.length;
  if (mediumActive > 0) reasons.push(`${mediumActive} other open incident${mediumActive > 1 ? "s" : ""}`);
  if (upcoming.length - overdue.length > 0) reasons.push(`${upcoming.length} bill${upcoming.length > 1 ? "s" : ""} due within 14 days`);

  const level = overdue.length || severeActive.length ? "at_risk" : reasons.length ? "attention" : "clear";
  const label = level === "at_risk" ? "Action needed" : level === "attention" ? "Trading — keep an eye on" : "All clear";

  return {
    electricitySpend6m: round2(prepaid + elecBills),
    prepaidSpend6m: round2(prepaid),
    outstandingTotal: round2(outstanding.reduce((s, b) => s + b.amount, 0)),
    outstandingCount: outstanding.length,
    overdueCount: overdue.length,
    upcomingDeadlines: upcoming,
    activeIncidents: active,
    unresolvedComplaints: complaints,
    estimatedLosses30d: round2(losses30),
    estimatedLossesTotal: round2(lossesAll),
    impactCount: state.impacts.length,
    operationalStatus: { level, label, reasons },
  };
}

export function impactForIncident(state: AppState, incidentId: string) {
  return state.impacts.filter((r) => r.incidentId === incidentId);
}
