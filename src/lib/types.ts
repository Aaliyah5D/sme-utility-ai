// Core domain model for SME Utility Guardian.
// Field names map 1:1 onto the Supabase columns (camelCase <-> snake_case).

export type AppMode = "demo" | "local" | "supabase";

export const BUSINESS_CATEGORIES = [
  "Spaza Shop",
  "Hair Salon / Barbershop",
  "Restaurant / Café",
  "Independent Retailer",
  "Workshop / Repairs",
  "Small Manufacturing",
  "Other",
] as const;
export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];

export const PROVINCES = [
  "Gauteng",
  "Western Cape",
  "KwaZulu-Natal",
  "Eastern Cape",
  "Free State",
  "Limpopo",
  "Mpumalanga",
  "North West",
  "Northern Cape",
] as const;

export interface Business {
  id: string;
  name: string;
  category: BusinessCategory;
  address: string;
  city: string;
  province: string;
  ownerName: string;
  email: string;
  phone: string;
  electricityMeter?: string;
  waterAccount?: string;
  /** Owner's estimate of average trading revenue per hour (ZAR). Used as a default in loss estimates. */
  hourlyRevenue: number;
  tradingHours: string;
  isDemo: boolean;
  createdAt: string;
}

export interface Preferences {
  billReminders: boolean;
  reminderDaysBefore: number;
  incidentAlerts: boolean;
  purchaseAlerts: boolean;
  aiRecommendations: boolean;
}

export type ValidationState = "unverified" | "valid" | "invalid";
export type IntegrationMode = "live" | "simulation";

export interface Meter {
  id: string;
  meterNumber: string;
  label: string;
  provider: string;
  validation: ValidationState;
  validationMode?: IntegrationMode;
  supportInfo?: string;
  lastValidatedAt?: string;
  createdAt: string;
}

export const UTILITY_TYPES = ["electricity", "water", "sanitation", "rates", "other"] as const;
export type UtilityType = (typeof UTILITY_TYPES)[number];

export const BILL_STATUSES = ["paid", "unpaid", "overdue", "pending_verification"] as const;
export type BillStatus = (typeof BILL_STATUSES)[number];

export interface UtilityBill {
  id: string;
  utilityType: UtilityType;
  provider: string;
  accountNumber: string;
  periodStart: string; // yyyy-mm-dd
  periodEnd: string;
  amount: number;
  dueDate: string; // yyyy-mm-dd
  status: BillStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export const TRANSACTION_STATUSES = [
  "pending_confirmation",
  "processing",
  "successful",
  "failed",
  "cancelled",
] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export interface ElectricityTransaction {
  id: string;
  meterNumber: string;
  amount: number;
  status: TransactionStatus;
  mode: IntegrationMode;
  /** Provider reference. Only ever set from a live integration response. */
  providerReference?: string;
  /** Simulation-only identifier, always prefixed SIM-. Never a real token. */
  simulationReference?: string;
  estimatedUnitsKwh?: number;
  failureReason?: string;
  source: "owner" | "guardian_ai" | "demo_seed";
  createdAt: string;
  updatedAt: string;
}

export const INCIDENT_TYPES = [
  "electricity_outage",
  "water_interruption",
  "pothole",
  "damaged_infrastructure",
  "sewer",
  "other",
] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const SEVERITIES = ["low", "medium", "high", "critical"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const INCIDENT_STATUSES = [
  "draft",
  "pending_submission",
  "submitted",
  "acknowledged",
  "resolved",
] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export interface ComplaintReport {
  content: string;
  generatedBy: "grok" | "template";
  model?: string;
  generatedAt: string;
}

export interface Incident {
  id: string;
  type: IncidentType;
  title: string;
  location: string;
  occurredAt: string; // ISO
  description: string;
  severity: Severity;
  durationHours: number;
  affectedActivities: string[];
  photoUrl?: string; // data URL (local/demo) or storage URL (Supabase)
  status: IncidentStatus;
  /** Only set when the owner supplies it, or an integration verifies it. */
  municipalReference?: string;
  referenceSource?: "owner_supplied" | "verified_integration";
  complaintReport?: ComplaintReport;
  aiRecommendations?: string[];
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

export interface ImpactRecord {
  id: string;
  incidentId?: string;
  disruptionType: IncidentType;
  durationHours: number;
  hourlyRevenue: number;
  missedSales: number;
  missedSalesOverlap: boolean;
  damagedStock: number;
  additionalExpenses: number;
  otherLosses: number;
  revenueLoss: number;
  totalImpact: number;
  notes?: string;
  createdAt: string;
}

export type NotificationKind =
  | "bill_due"
  | "bill_overdue"
  | "incident_unresolved"
  | "incident_high_priority"
  | "incident_follow_up"
  | "purchase_failed"
  | "ai_recommendation";

export interface AppNotification {
  id: string;
  sourceKey: string;
  kind: NotificationKind;
  severity: Severity;
  title: string;
  message: string;
  href: string;
  read: boolean;
  createdAt: string;
}

export interface ToolTraceEntry {
  tool: string;
  summary: string;
}

export type ProposalKind =
  | "electricity_purchase"
  | "incident_report"
  | "utility_bill"
  | "impact_record";

export interface Proposal {
  id: string;
  kind: ProposalKind;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  state: "awaiting_confirmation" | "confirmed" | "dismissed";
  /** Entity created once the owner confirmed (e.g. transaction id). */
  resultId?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  mode?: "grok" | "simulation";
  model?: string;
  proposals?: Proposal[];
  toolTrace?: ToolTraceEntry[];
  error?: boolean;
}

export interface ActivityLog {
  id: string;
  entityType: "incident" | "bill" | "transaction" | "impact" | "meter" | "business";
  entityId: string;
  incidentId?: string;
  action: string;
  description: string;
  actor: "owner" | "guardian_ai" | "system";
  createdAt: string;
}

export interface AiInsight {
  content: string;
  model?: string;
  generatedAt: string;
}

export interface AppState {
  version: number;
  business: Business | null;
  preferences: Preferences;
  meters: Meter[];
  bills: UtilityBill[];
  transactions: ElectricityTransaction[];
  incidents: Incident[];
  impacts: ImpactRecord[];
  notifications: AppNotification[];
  messages: ChatMessage[];
  activity: ActivityLog[];
  aiInsight?: AiInsight | null;
}

export type CollectionKey =
  | "meters"
  | "bills"
  | "transactions"
  | "incidents"
  | "impacts"
  | "notifications"
  | "messages"
  | "activity";

export type IntegrationStatus = "connected" | "not_configured" | "simulation" | "error";
