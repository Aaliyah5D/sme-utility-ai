import type {
  BillStatus,
  IncidentStatus,
  IncidentType,
  Severity,
  TransactionStatus,
  UtilityType,
} from "./types";

export const INCIDENT_TYPE_LABEL: Record<IncidentType, string> = {
  electricity_outage: "Electricity outage",
  water_interruption: "Water interruption",
  pothole: "Pothole",
  damaged_infrastructure: "Damaged infrastructure",
  sewer: "Sewer problem",
  other: "Other disruption",
};

export const INCIDENT_STATUS_LABEL: Record<IncidentStatus, string> = {
  draft: "Draft",
  pending_submission: "Pending submission",
  submitted: "Submitted",
  acknowledged: "Acknowledged",
  resolved: "Resolved",
};

export const SEVERITY_LABEL: Record<Severity, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export const BILL_STATUS_LABEL: Record<BillStatus, string> = {
  paid: "Paid",
  unpaid: "Unpaid",
  overdue: "Overdue",
  pending_verification: "Pending verification",
};

export const UTILITY_TYPE_LABEL: Record<UtilityType, string> = {
  electricity: "Electricity",
  water: "Water",
  sanitation: "Refuse & sanitation",
  rates: "Property rates",
  other: "Other",
};

export const TRANSACTION_STATUS_LABEL: Record<TransactionStatus, string> = {
  pending_confirmation: "Pending confirmation",
  processing: "Processing",
  successful: "Successful",
  failed: "Failed",
  cancelled: "Cancelled",
};

export const SEVERITY_RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export const AFFECTED_ACTIVITY_OPTIONS = [
  "Card / mobile payments",
  "Refrigeration & cold stock",
  "Lighting & trading hours",
  "Food preparation",
  "Hair & beauty equipment",
  "Machinery & tools",
  "Customer access to premises",
  "Deliveries & stock collection",
  "Cleaning & hygiene",
  "Staff attendance",
];
