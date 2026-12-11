import { INCIDENT_TYPE_LABEL, UTILITY_TYPE_LABEL } from "../labels";
import type { AppState, Severity } from "../types";
import { daysSince, daysUntil, formatDate, formatZAR, round2 } from "../utils";
import { effectiveBillStatus, isUnresolved } from "./derive";

export interface Recommendation {
  id: string;
  priority: Severity;
  category: "bills" | "electricity" | "incidents" | "losses" | "resilience";
  title: string;
  detail: string;
  /** The recorded facts this recommendation is based on. */
  basis: string[];
  action?: { label: string; href: string };
}

const RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/**
 * Rules-based, data-grounded recommendations. Every statement is derived from
 * records in the app; nothing is invented. Grok may later summarise these.
 */
export function buildRecommendations(state: AppState, now = new Date()): Recommendation[] {
  const recs: Recommendation[] = [];

  // ── Bills ─────────────────────────────────────────────
  for (const b of state.bills) {
    const s = effectiveBillStatus(b, now);
    const d = daysUntil(b.dueDate, now);
    const name = `${UTILITY_TYPE_LABEL[b.utilityType]} account ${b.accountNumber}`;
    if (s === "overdue") {
      recs.push({
        id: `bill-overdue-${b.id}`,
        priority: -d >= 14 ? "critical" : "high",
        category: "bills",
        title: `Pay or query your overdue ${UTILITY_TYPE_LABEL[b.utilityType].toLowerCase()} bill`,
        detail: `${formatZAR(b.amount)} was due on ${formatDate(b.dueDate)} (${-d} day${-d === 1 ? "" : "s"} ago). Overdue municipal accounts can lead to interest charges and service restrictions. If you have already paid, mark it as "pending verification" and keep your proof of payment.`,
        basis: [`${name}: ${formatZAR(b.amount)}, due ${formatDate(b.dueDate)}, status unpaid`],
        action: { label: "Open utility bills", href: "/bills?status=overdue" },
      });
    } else if (s === "unpaid" && d >= 0 && d <= 7) {
      recs.push({
        id: `bill-due-${b.id}`,
        priority: d <= 2 ? "high" : "medium",
        category: "bills",
        title: `${UTILITY_TYPE_LABEL[b.utilityType]} bill due ${d === 0 ? "today" : `in ${d} day${d === 1 ? "" : "s"}`}`,
        detail: `Plan for ${formatZAR(b.amount)} by ${formatDate(b.dueDate)} to avoid it becoming overdue.`,
        basis: [`${name}: ${formatZAR(b.amount)}, due ${formatDate(b.dueDate)}`],
        action: { label: "View bill", href: "/bills" },
      });
    } else if (s === "pending_verification" && daysSince(b.updatedAt, now) >= 7) {
      recs.push({
        id: `bill-verify-${b.id}`,
        priority: "low",
        category: "bills",
        title: "Confirm a payment that is still pending verification",
        detail: `Your ${UTILITY_TYPE_LABEL[b.utilityType].toLowerCase()} payment of ${formatZAR(b.amount)} has been pending verification for ${daysSince(b.updatedAt, now)} days. Check your next municipal statement and mark it paid once it reflects.`,
        basis: [`${name}: pending verification since ${formatDate(b.updatedAt)}`],
        action: { label: "Update bill", href: "/bills" },
      });
    }
  }

  // ── Incidents ─────────────────────────────────────────
  const unresolved = state.incidents.filter(isUnresolved);
  for (const i of unresolved) {
    const age = daysSince(i.createdAt, now);
    if (i.status === "submitted" && age >= 3) {
      recs.push({
        id: `inc-follow-${i.id}`,
        priority: i.severity === "critical" || i.severity === "high" ? "high" : "medium",
        category: "incidents",
        title: `Follow up: "${i.title}" has not been acknowledged`,
        detail: `This complaint was marked submitted ${age} days ago and has no acknowledgement recorded. Guardian AI can draft a follow-up message${i.municipalReference ? ` quoting reference ${i.municipalReference}` : ""}.`,
        basis: [`${INCIDENT_TYPE_LABEL[i.type]} reported ${formatDate(i.createdAt)}, status submitted`],
        action: { label: "Open incident", href: `/incidents/${i.id}` },
      });
    } else if ((i.status === "draft" || i.status === "pending_submission") && age >= 1) {
      recs.push({
        id: `inc-submit-${i.id}`,
        priority: i.severity === "critical" || i.severity === "high" ? "high" : "medium",
        category: "incidents",
        title: `Submit your prepared complaint: "${i.title}"`,
        detail: `This incident has been ${i.status === "draft" ? "a draft" : "waiting for submission"} for ${age} days. The municipality cannot act on a complaint it has not received. Generate the complaint report, lodge it via the municipal channel, and record the reference number you are given.`,
        basis: [`${INCIDENT_TYPE_LABEL[i.type]} created ${formatDate(i.createdAt)}, status ${i.status.replace("_", " ")}`],
        action: { label: "Prepare complaint", href: `/incidents/${i.id}` },
      });
    } else if (i.status === "acknowledged" && age >= 10) {
      recs.push({
        id: `inc-escalate-${i.id}`,
        priority: "medium",
        category: "incidents",
        title: `Escalate: "${i.title}" acknowledged but unresolved for ${age} days`,
        detail: "Consider contacting your ward councillor's office with the reference number and your estimated losses.",
        basis: [`Acknowledged incident, open ${age} days`],
        action: { label: "Open incident", href: `/incidents/${i.id}` },
      });
    }
  }

  // ── Electricity disruption frequency ─────────────────
  const elecOutages30 = state.incidents.filter(
    (i) => i.type === "electricity_outage" && daysSince(i.occurredAt, now) <= 30,
  );
  if (elecOutages30.length >= 2) {
    const hours = round2(elecOutages30.reduce((s, i) => s + i.durationHours, 0));
    recs.push({
      id: "resilience-power",
      priority: elecOutages30.length >= 3 ? "high" : "medium",
      category: "resilience",
      title: `${elecOutages30.length} electricity interruptions in the last 30 days`,
      detail: `You recorded ${hours} hours without power. Consider rechargeable LED lighting, a small UPS or power bank for your card machine and phone, and freezer ice packs to protect cold stock during outages.`,
      basis: elecOutages30.map((i) => `${formatDate(i.occurredAt)}: ${i.durationHours} h — ${i.title}`),
      action: { label: "View incident history", href: "/history?type=electricity_outage" },
    });
  }

  // ── Loss trend (only when both periods have data) ────
  const last30 = state.impacts.filter((r) => daysSince(r.createdAt, now) <= 30);
  const prev30 = state.impacts.filter((r) => {
    const d = daysSince(r.createdAt, now);
    return d > 30 && d <= 60;
  });
  const sum = (a: typeof last30) => round2(a.reduce((s, r) => s + r.totalImpact, 0));
  if (last30.length && prev30.length) {
    const a = sum(last30);
    const b = sum(prev30);
    if (a > b) {
      recs.push({
        id: "loss-trend",
        priority: a > b * 1.5 ? "high" : "medium",
        category: "losses",
        title: "Your estimated disruption losses are increasing",
        detail: `Estimated losses in the last 30 days were ${formatZAR(a)}, up from ${formatZAR(b)} in the 30 days before. Keep recording impacts — they strengthen any complaint or claim.`,
        basis: [`${last30.length} impact record(s) last 30 days`, `${prev30.length} impact record(s) in the previous 30 days`],
        action: { label: "Open Business Impact", href: "/impact" },
      });
    }
  }

  const stockLoss = round2(state.impacts.reduce((s, r) => s + r.damagedStock, 0));
  if (stockLoss >= 1000) {
    recs.push({
      id: "loss-stock",
      priority: "medium",
      category: "losses",
      title: `Protect cold stock — ${formatZAR(stockLoss)} written off so far`,
      detail: "Keep fridge doors closed during outages, move high-value perishables to a cooler box with ice, and order smaller quantities of perishables in weeks with frequent outages.",
      basis: [`Sum of damaged stock across ${state.impacts.filter((r) => r.damagedStock > 0).length} impact record(s)`],
      action: { label: "Open Business Impact", href: "/impact" },
    });
  }

  const unassessed = state.incidents.filter(
    (i) => i.durationHours > 0 && !state.impacts.some((r) => r.incidentId === i.id) && daysSince(i.occurredAt, now) <= 45,
  );
  if (unassessed.length) {
    recs.push({
      id: "loss-unassessed",
      priority: "low",
      category: "losses",
      title: `Estimate the financial impact of ${unassessed.length} incident${unassessed.length > 1 ? "s" : ""}`,
      detail: "Recording what each disruption cost you makes complaints more persuasive and shows where to invest in backup.",
      basis: unassessed.map((i) => `${i.title} (${formatDate(i.occurredAt)}) — no impact record`),
      action: { label: "Calculate losses", href: "/impact" },
    });
  }

  // ── Prepaid electricity ───────────────────────────────
  const failed = state.transactions.filter((t) => t.status === "failed" && daysSince(t.updatedAt, now) <= 14);
  if (failed.length) {
    recs.push({
      id: "elec-failed",
      priority: "medium",
      category: "electricity",
      title: `${failed.length} electricity purchase${failed.length > 1 ? "s" : ""} failed recently`,
      detail: "Check the meter number and try again. A failed purchase does not deliver a token.",
      basis: failed.map((t) => `${formatZAR(t.amount)} on ${formatDate(t.createdAt)}: ${t.failureReason ?? "failed"}`),
      action: { label: "Open Electricity", href: "/electricity" },
    });
  }
  const pendingTx = state.transactions.filter((t) => t.status === "pending_confirmation");
  if (pendingTx.length) {
    recs.push({
      id: "elec-pending",
      priority: "medium",
      category: "electricity",
      title: "An electricity purchase is waiting for your confirmation",
      detail: "Nothing has been bought yet. Confirm or cancel the prepared purchase.",
      basis: pendingTx.map((t) => `${formatZAR(t.amount)} for meter ${t.meterNumber}`),
      action: { label: "Review purchase", href: "/electricity" },
    });
  }
  const ok = state.transactions
    .filter((t) => t.status === "successful")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (ok.length >= 4) {
    const gaps: number[] = [];
    for (let k = 1; k < ok.length; k++) {
      gaps.push((new Date(ok[k].createdAt).getTime() - new Date(ok[k - 1].createdAt).getTime()) / 86_400_000);
    }
    const avg = gaps.reduce((s, g) => s + g, 0) / gaps.length;
    const since = daysSince(ok[ok.length - 1].createdAt, now);
    if (since >= Math.round(avg) - 1) {
      recs.push({
        id: "elec-topup",
        priority: since > avg * 1.3 ? "high" : "medium",
        category: "electricity",
        title: "You may be due for an electricity top-up",
        detail: `You usually buy prepaid electricity about every ${Math.round(avg)} days; your last recorded purchase was ${since} days ago. Check your meter balance before trading hours.`,
        basis: [`${ok.length} successful purchases on record`, `Last purchase ${formatDate(ok[ok.length - 1].createdAt)}`],
        action: { label: "Prepare purchase", href: "/electricity" },
      });
    }
  }
  if (state.meters.some((m) => m.validation === "unverified")) {
    recs.push({
      id: "elec-validate",
      priority: "low",
      category: "electricity",
      title: "Validate your prepaid meter",
      detail: "Validating the meter number first avoids failed purchases.",
      basis: state.meters.filter((m) => m.validation === "unverified").map((m) => `Meter ${m.meterNumber} not validated`),
      action: { label: "Open Electricity", href: "/electricity" },
    });
  }

  return recs.sort((a, b) => RANK[a.priority] - RANK[b.priority]);
}
