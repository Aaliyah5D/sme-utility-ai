import "server-only";
import { z } from "zod";
import { effectiveBillStatus, isOpenComplaint, isUnresolved } from "../engine/derive";
import { calculateImpact } from "../engine/impact";
import { buildRecommendations } from "../engine/recommendations";
import { validateMeter } from "../integrations/simcloud";
import { INCIDENT_TYPE_LABEL, UTILITY_TYPE_LABEL } from "../labels";
import { BILL_STATUSES, INCIDENT_STATUSES, INCIDENT_TYPES, SEVERITIES, UTILITY_TYPES, type AppState, type Proposal } from "../types";
import { daysUntil, formatZAR, newId } from "../utils";
import type { GrokTool } from "../integrations/grok";

export interface ToolOutcome {
  result: unknown; // JSON returned to the model
  summary: string; // human-readable trace line
  proposal?: Proposal;
}

const tool = (name: string, description: string, properties: Record<string, unknown> = {}, required: string[] = []): GrokTool => ({
  type: "function",
  function: { name, description, parameters: { type: "object", properties, required, additionalProperties: false } },
});

const num = (description: string) => ({ type: "number", description });
const str = (description: string, extra: Record<string, unknown> = {}) => ({ type: "string", description, ...extra });

export const GUARDIAN_TOOLS: GrokTool[] = [
  tool("get_business_profile", "Get the business profile: name, category, location, meter and water account numbers, average hourly revenue and trading hours."),
  tool("list_utility_bills", "List recorded utility bills with effective status (overdue is computed from due date) and days until due.", {
    status: str("Optional filter", { enum: [...BILL_STATUSES] }),
    utility_type: str("Optional filter", { enum: [...UTILITY_TYPES] }),
  }),
  tool("get_upcoming_reminders", "Bills due within the next N days plus overdue bills, i.e. what in-app reminders are tracking.", { days: num("Look-ahead window in days, default 14") }),
  tool("list_incidents", "List infrastructure incidents/complaints with status, severity, duration and municipal reference (only if supplied).", {
    status: str("Optional status filter", { enum: [...INCIDENT_STATUSES] }),
    type: str("Optional type filter", { enum: [...INCIDENT_TYPES] }),
    unresolved_only: { type: "boolean", description: "Only incidents that are not resolved" },
  }),
  tool("list_impact_records", "List saved financial impact (estimated loss) records, optionally for one incident.", { incident_id: str("Optional incident id") }),
  tool("list_electricity", "List prepaid meters and recent electricity purchase transactions with status and mode (live/simulation)."),
  tool("validate_meter", "Validate a prepaid electricity meter number and retrieve support information (SIMcloud when configured, otherwise simulation).", { meter_number: str("Prepaid meter number") }, ["meter_number"]),
  tool(
    "calculate_business_impact",
    "Deterministic loss calculator. ALWAYS use this for loss arithmetic. Returns estimated revenue loss, breakdown and total estimated impact.",
    {
      duration_hours: num("Hours the disruption affected trading"),
      hourly_revenue: num("Estimated revenue per trading hour in ZAR (use business default if owner does not know)"),
      missed_sales: num("Specific missed sales in ZAR, 0 if none"),
      missed_sales_overlap: { type: "boolean", description: "true if missed sales describe the same lost trading as hours × hourly revenue" },
      damaged_stock: num("Value of damaged/spoiled stock in ZAR"),
      additional_expenses: num("Extra costs: fuel, ice, bottled water, transport, in ZAR"),
      other_losses: num("Other operational losses in ZAR"),
    },
    ["duration_hours", "hourly_revenue"],
  ),
  tool("get_recommendations", "Data-grounded recommendations computed from the business's records, prioritised by urgency."),
  tool(
    "propose_electricity_purchase",
    "Prepare a prepaid electricity purchase. Creates a PENDING CONFIRMATION request the owner must approve in the app. Does not buy anything.",
    { meter_number: str("Meter number"), amount: num("Amount in ZAR, between 20 and 5000") },
    ["meter_number", "amount"],
  ),
  tool(
    "propose_incident_report",
    "Prepare an infrastructure incident record (saved as a draft after owner confirmation). Does not submit anything to the municipality.",
    {
      type: str("Incident type", { enum: [...INCIDENT_TYPES] }),
      title: str("Short title"),
      location: str("Where the problem is"),
      description: str("Factual description from the owner"),
      severity: str("Severity", { enum: [...SEVERITIES] }),
      duration_hours: num("Hours of disruption so far, 0 if not applicable"),
      affected_activities: { type: "array", items: { type: "string" }, description: "Business activities affected" },
      occurred_at: str("ISO date-time when it started, if known"),
    },
    ["type", "title", "location", "description", "severity"],
  ),
  tool(
    "propose_utility_bill",
    "Prepare a utility bill record for the owner to confirm. Does not pay anything.",
    {
      utility_type: str("Utility", { enum: [...UTILITY_TYPES] }),
      provider: str("Municipality or provider name as given by the owner"),
      account_number: str("Account number"),
      amount: num("Invoice amount in ZAR"),
      due_date: str("Due date yyyy-mm-dd"),
      period_start: str("Billing period start yyyy-mm-dd"),
      period_end: str("Billing period end yyyy-mm-dd"),
      notes: str("Optional notes"),
    },
    ["utility_type", "account_number", "amount", "due_date"],
  ),
  tool(
    "propose_impact_record",
    "Prepare a financial impact record (estimated losses) to save against an incident, after owner confirmation.",
    {
      incident_id: str("Incident id to link, if any"),
      disruption_type: str("Disruption type", { enum: [...INCIDENT_TYPES] }),
      duration_hours: num("Hours"),
      hourly_revenue: num("ZAR per hour"),
      missed_sales: num("ZAR"),
      missed_sales_overlap: { type: "boolean", description: "Missed sales same as hourly loss" },
      damaged_stock: num("ZAR"),
      additional_expenses: num("ZAR"),
      other_losses: num("ZAR"),
      notes: str("Short notes"),
    },
    ["disruption_type", "duration_hours", "hourly_revenue"],
  ),
];

// ── Argument schemas (model output is untrusted) ─────────────
const money = z.coerce.number().min(0).max(10_000_000).default(0);
const impactArgs = z.object({
  incident_id: z.string().max(80).optional(),
  disruption_type: z.enum(INCIDENT_TYPES).default("electricity_outage"),
  duration_hours: z.coerce.number().min(0).max(24 * 60),
  hourly_revenue: money,
  missed_sales: money,
  missed_sales_overlap: z.boolean().default(true),
  damaged_stock: money,
  additional_expenses: money,
  other_losses: money,
  notes: z.string().max(1000).optional(),
});

function impactInputFrom(a: z.infer<typeof impactArgs>) {
  return {
    durationHours: a.duration_hours,
    hourlyRevenue: a.hourly_revenue,
    missedSales: a.missed_sales,
    missedSalesOverlap: a.missed_sales_overlap,
    damagedStock: a.damaged_stock,
    additionalExpenses: a.additional_expenses,
    otherLosses: a.other_losses,
  };
}

const proposal = (kind: Proposal["kind"], title: string, summary: string, payload: Record<string, unknown>): Proposal => ({
  id: newId(),
  kind,
  title,
  summary,
  payload,
  state: "awaiting_confirmation",
});

export async function runTool(name: string, rawArgs: unknown, state: AppState): Promise<ToolOutcome> {
  const args = (rawArgs && typeof rawArgs === "object" ? rawArgs : {}) as Record<string, unknown>;
  const b = state.business!;
  try {
    switch (name) {
      case "get_business_profile":
        return {
          result: { name: b.name, category: b.category, address: b.address, city: b.city, province: b.province, electricityMeter: b.electricityMeter, waterAccount: b.waterAccount, hourlyRevenue: b.hourlyRevenue, tradingHours: b.tradingHours, isDemo: b.isDemo },
          summary: "Read business profile",
        };
      case "list_utility_bills": {
        const bills = state.bills
          .map((x) => ({ ...x, effectiveStatus: effectiveBillStatus(x), daysUntilDue: daysUntil(x.dueDate) }))
          .filter((x) => !args.status || x.effectiveStatus === args.status)
          .filter((x) => !args.utility_type || x.utilityType === args.utility_type)
          .sort((x, y) => x.dueDate.localeCompare(y.dueDate));
        return { result: { count: bills.length, bills }, summary: `Read ${bills.length} utility bill(s)` };
      }
      case "get_upcoming_reminders": {
        const days = Math.min(Math.max(Number(args.days) || 14, 1), 90);
        const items = state.bills
          .map((x) => ({ id: x.id, utility: UTILITY_TYPE_LABEL[x.utilityType], account: x.accountNumber, amount: x.amount, dueDate: x.dueDate, status: effectiveBillStatus(x), daysUntilDue: daysUntil(x.dueDate) }))
          .filter((x) => x.status === "overdue" || (x.status === "unpaid" && x.daysUntilDue <= days))
          .sort((x, y) => x.dueDate.localeCompare(y.dueDate));
        return {
          result: { windowDays: days, reminders: items, note: "In-app reminders are generated automatically from these due dates (Notifications page). No SMS/email is sent." },
          summary: `Found ${items.length} bill reminder(s)`,
        };
      }
      case "list_incidents": {
        const list = state.incidents
          .filter((i) => !args.status || i.status === args.status)
          .filter((i) => !args.type || i.type === args.type)
          .filter((i) => !args.unresolved_only || isUnresolved(i))
          .map((i) => ({
            id: i.id, type: INCIDENT_TYPE_LABEL[i.type], title: i.title, status: i.status, severity: i.severity,
            occurredAt: i.occurredAt, durationHours: i.durationHours, location: i.location, description: i.description.slice(0, 400),
            affectedActivities: i.affectedActivities,
            municipalReference: i.municipalReference ?? null, referenceSource: i.referenceSource ?? null,
            isOpenComplaint: isOpenComplaint(i),
            estimatedLoss: state.impacts.filter((r) => r.incidentId === i.id).reduce((s, r) => s + r.totalImpact, 0) || null,
          }));
        return { result: { count: list.length, incidents: list }, summary: `Read ${list.length} incident(s)` };
      }
      case "list_impact_records": {
        const list = state.impacts.filter((r) => !args.incident_id || r.incidentId === args.incident_id);
        return { result: { count: list.length, records: list, note: "All figures are estimates, not verified losses." }, summary: `Read ${list.length} impact record(s)` };
      }
      case "list_electricity":
        return {
          result: { meters: state.meters, transactions: state.transactions.slice(0, 15) },
          summary: `Read ${state.meters.length} meter(s) and ${Math.min(state.transactions.length, 15)} transaction(s)`,
        };
      case "validate_meter": {
        const meter = z.string().trim().min(1).max(40).parse(args.meter_number);
        const v = await validateMeter(meter);
        return { result: v, summary: `Validated meter ${meter} (${v.mode}): ${v.valid && v.supported ? "supported" : "not supported"}` };
      }
      case "calculate_business_impact": {
        const a = impactArgs.parse({ ...args, disruption_type: args.disruption_type ?? "electricity_outage" });
        const r = calculateImpact(impactInputFrom(a));
        return { result: { ...r, disclaimer: "Estimated losses based on owner-provided figures; not verified." }, summary: `Calculated estimated impact: ${formatZAR(r.totalImpact)}` };
      }
      case "get_recommendations": {
        const recs = buildRecommendations(state).slice(0, 8);
        return { result: recs.map(({ priority, title, detail, basis }) => ({ priority, title, detail, basis })), summary: `Computed ${recs.length} recommendation(s)` };
      }
      case "propose_electricity_purchase": {
        const a = z.object({ meter_number: z.string().trim().min(1).max(40), amount: z.coerce.number().min(20).max(5000) }).parse(args);
        const v = await validateMeter(a.meter_number);
        if (!v.valid || !v.supported) {
          return { result: { prepared: false, reason: v.supportInfo, mode: v.mode }, summary: `Purchase not prepared — meter ${a.meter_number} not supported` };
        }
        const amount = Math.round(a.amount * 100) / 100;
        const p = proposal("electricity_purchase", `Buy ${formatZAR(amount)} electricity`, `Meter ${a.meter_number} · ${v.mode === "simulation" ? "SIMULATION — no real money will move" : "LIVE purchase via SIMcloud"}`, { meterNumber: a.meter_number, amount, mode: v.mode });
        return { result: { prepared: true, status: "pending_confirmation", mode: v.mode, note: "Owner must confirm in the app. Nothing has been purchased." }, summary: `Prepared ${formatZAR(amount)} purchase (awaiting confirmation)`, proposal: p };
      }
      case "propose_incident_report": {
        const a = z
          .object({
            type: z.enum(INCIDENT_TYPES),
            title: z.string().trim().min(3).max(120),
            location: z.string().trim().min(2).max(200),
            description: z.string().trim().min(5).max(2000),
            severity: z.enum(SEVERITIES),
            duration_hours: z.coerce.number().min(0).max(24 * 60).default(0),
            affected_activities: z.array(z.string().max(80)).max(12).default([]),
            occurred_at: z.string().max(40).optional(),
          })
          .parse(args);
        const occurred = a.occurred_at && !Number.isNaN(Date.parse(a.occurred_at)) ? new Date(a.occurred_at).toISOString() : new Date().toISOString();
        const p = proposal("incident_report", a.title, `${INCIDENT_TYPE_LABEL[a.type]} · ${a.severity} severity · ${a.location}`, {
          type: a.type, title: a.title, location: a.location, description: a.description, severity: a.severity,
          durationHours: a.duration_hours, affectedActivities: a.affected_activities, occurredAt: occurred,
        });
        return { result: { prepared: true, note: "Owner must confirm to save it as a draft incident. Not submitted to any municipality." }, summary: `Prepared incident draft: ${a.title}`, proposal: p };
      }
      case "propose_utility_bill": {
        const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
        const a = z
          .object({
            utility_type: z.enum(UTILITY_TYPES),
            provider: z.string().trim().max(120).default(""),
            account_number: z.string().trim().min(2).max(40),
            amount: z.coerce.number().positive().max(10_000_000),
            due_date: date,
            period_start: date.optional(),
            period_end: date.optional(),
            notes: z.string().max(500).optional(),
          })
          .parse(args);
        const p = proposal("utility_bill", `Record ${UTILITY_TYPE_LABEL[a.utility_type].toLowerCase()} bill of ${formatZAR(a.amount)}`, `Account ${a.account_number} · due ${a.due_date}`, {
          utilityType: a.utility_type, provider: a.provider, accountNumber: a.account_number, amount: a.amount,
          dueDate: a.due_date, periodStart: a.period_start ?? a.due_date, periodEnd: a.period_end ?? a.due_date, notes: a.notes,
        });
        return { result: { prepared: true, note: "Owner must confirm to save. No payment is made." }, summary: "Prepared utility bill record", proposal: p };
      }
      case "propose_impact_record": {
        const a = impactArgs.parse(args);
        if (a.incident_id && !state.incidents.some((i) => i.id === a.incident_id)) a.incident_id = undefined;
        const r = calculateImpact(impactInputFrom(a));
        const p = proposal("impact_record", `Save estimated impact of ${formatZAR(r.totalImpact)}`, `${INCIDENT_TYPE_LABEL[a.disruption_type]} · ${a.duration_hours} h · estimate, not verified`, {
          incidentId: a.incident_id, disruptionType: a.disruption_type, ...impactInputFrom(a), revenueLoss: r.revenueLoss, totalImpact: r.totalImpact, notes: a.notes,
        });
        return { result: { prepared: true, calculation: r }, summary: `Prepared impact record (${formatZAR(r.totalImpact)})`, proposal: p };
      }
      default:
        return { result: { error: `Unknown tool ${name}` }, summary: `Unknown tool ${name}` };
    }
  } catch (e) {
    const msg = e instanceof z.ZodError ? `Invalid arguments: ${e.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}` : "Tool failed";
    return { result: { error: msg }, summary: `${name} failed: ${msg}` };
  }
}
