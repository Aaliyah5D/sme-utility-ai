import { UTILITY_TYPE_LABEL } from "../labels";
import type { AppNotification, AppState } from "../types";
import { daysSince, daysUntil, formatDate, formatZAR, newId } from "../utils";
import { effectiveBillStatus, isUnresolved } from "./derive";
import { buildRecommendations } from "./recommendations";

type Candidate = Omit<AppNotification, "id" | "read" | "createdAt">;

/** Build the notifications that the current data and preferences call for. */
export function deriveNotificationCandidates(state: AppState, now = new Date()): Candidate[] {
  const p = state.preferences;
  const out: Candidate[] = [];

  if (p.billReminders) {
    for (const b of state.bills) {
      const s = effectiveBillStatus(b, now);
      const d = daysUntil(b.dueDate, now);
      const label = UTILITY_TYPE_LABEL[b.utilityType];
      if (s === "overdue") {
        out.push({
          sourceKey: `bill_overdue:${b.id}`,
          kind: "bill_overdue",
          severity: "critical",
          title: `${label} bill overdue`,
          message: `${formatZAR(b.amount)} was due ${formatDate(b.dueDate)} (account ${b.accountNumber}).`,
          href: "/bills?status=overdue",
        });
      } else if (s === "unpaid" && d >= 0 && d <= p.reminderDaysBefore) {
        out.push({
          sourceKey: `bill_due:${b.id}:${b.dueDate}`,
          kind: "bill_due",
          severity: d <= 2 ? "high" : "medium",
          title: `${label} bill due ${d === 0 ? "today" : `in ${d} day${d === 1 ? "" : "s"}`}`,
          message: `${formatZAR(b.amount)} due ${formatDate(b.dueDate)} (account ${b.accountNumber}).`,
          href: "/bills",
        });
      }
    }
  }

  if (p.incidentAlerts) {
    for (const i of state.incidents.filter(isUnresolved)) {
      if (i.severity === "high" || i.severity === "critical") {
        out.push({
          sourceKey: `incident_high:${i.id}`,
          kind: "incident_high_priority",
          severity: i.severity,
          title: `High-priority incident open`,
          message: `${i.title} — status: ${i.status.replace("_", " ")}.`,
          href: `/incidents/${i.id}`,
        });
      } else {
        out.push({
          sourceKey: `incident_open:${i.id}`,
          kind: "incident_unresolved",
          severity: "medium",
          title: "Unresolved incident",
          message: `${i.title} — status: ${i.status.replace("_", " ")}.`,
          href: `/incidents/${i.id}`,
        });
      }
      if (i.status === "submitted" && daysSince(i.createdAt, now) >= 3) {
        out.push({
          sourceKey: `incident_follow:${i.id}`,
          kind: "incident_follow_up",
          severity: "high",
          title: "Complaint not yet acknowledged",
          message: `"${i.title}" was submitted ${daysSince(i.createdAt, now)} days ago. Consider a follow-up.`,
          href: `/incidents/${i.id}`,
        });
      }
    }
  }

  if (p.purchaseAlerts) {
    for (const t of state.transactions) {
      if (t.status === "failed" && daysSince(t.updatedAt, now) <= 14) {
        out.push({
          sourceKey: `purchase_failed:${t.id}`,
          kind: "purchase_failed",
          severity: "high",
          title: `${t.mode === "simulation" ? "Simulated e" : "E"}lectricity purchase failed`,
          message: `${formatZAR(t.amount)} for meter ${t.meterNumber}: ${t.failureReason ?? "failed"}.`,
          href: "/electricity",
        });
      }
    }
  }

  if (p.aiRecommendations) {
    for (const r of buildRecommendations(state, now).filter((r) => r.category === "resilience" || r.category === "losses").slice(0, 2)) {
      out.push({
        sourceKey: `rec:${r.id}`,
        kind: "ai_recommendation",
        severity: r.priority,
        title: "New recommendation",
        message: r.title,
        href: "/recommendations",
      });
    }
  }
  return out;
}

/**
 * Merge candidates into the stored list: keep read state and timestamps for
 * existing keys, add new ones, drop notifications whose condition has cleared.
 * Returns null when nothing changed.
 */
export function mergeNotifications(existing: AppNotification[], candidates: Candidate[], now = new Date()): AppNotification[] | null {
  const byKey = new Map(existing.map((n) => [n.sourceKey, n]));
  const next: AppNotification[] = candidates.map((c) => {
    const prev = byKey.get(c.sourceKey);
    if (prev) return { ...prev, ...c };
    return { ...c, id: newId(), read: false, createdAt: now.toISOString() };
  });
  const same =
    next.length === existing.length &&
    next.every((n) => {
      const prev = byKey.get(n.sourceKey);
      return prev && prev.title === n.title && prev.message === n.message && prev.severity === n.severity;
    });
  return same ? null : next.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
