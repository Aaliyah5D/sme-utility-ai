import { effectiveBillStatus } from "@/lib/engine/derive";
import { BILL_STATUS_LABEL, INCIDENT_STATUS_LABEL, SEVERITY_LABEL, TRANSACTION_STATUS_LABEL } from "@/lib/labels";
import type { ElectricityTransaction, IncidentStatus, Severity, UtilityBill } from "@/lib/types";
import { Badge, type BadgeTone } from "./badge";

const sevTone: Record<Severity, BadgeTone> = { low: "neutral", medium: "blue", high: "orange", critical: "red" };
export function SeverityBadge({ severity }: { severity: Severity }) {
  return <Badge tone={sevTone[severity]} dot>{SEVERITY_LABEL[severity]}</Badge>;
}

const incTone: Record<IncidentStatus, BadgeTone> = { draft: "neutral", pending_submission: "orange", submitted: "blue", acknowledged: "violet", resolved: "teal" };
export function IncidentStatusBadge({ status }: { status: IncidentStatus }) {
  return <Badge tone={incTone[status]}>{INCIDENT_STATUS_LABEL[status]}</Badge>;
}

export function BillStatusBadge({ bill }: { bill: UtilityBill }) {
  const s = effectiveBillStatus(bill);
  const tone: BadgeTone = s === "paid" ? "teal" : s === "overdue" ? "red" : s === "unpaid" ? "orange" : "blue";
  return <Badge tone={tone} dot>{BILL_STATUS_LABEL[s]}</Badge>;
}

export function TransactionStatusBadge({ tx }: { tx: ElectricityTransaction }) {
  const tone: BadgeTone =
    tx.status === "successful" ? "teal" : tx.status === "failed" ? "red" : tx.status === "cancelled" ? "neutral" : tx.status === "processing" ? "blue" : "orange";
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge tone={tone} dot>{TRANSACTION_STATUS_LABEL[tx.status]}</Badge>
      {tx.mode === "simulation" && <Badge tone="orange">Simulated</Badge>}
    </span>
  );
}
