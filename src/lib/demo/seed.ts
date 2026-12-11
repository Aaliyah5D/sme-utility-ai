import { calculateImpact } from "../engine/impact";
import type {
  ActivityLog,
  AppState,
  ElectricityTransaction,
  ImpactRecord,
  Incident,
  Meter,
  Preferences,
  UtilityBill,
} from "../types";
import { toDateInput } from "../utils";

/**
 * FICTIONAL DEMO DATA. Khanyisa Corner Store, its owner, contact details,
 * account numbers and references are invented for demonstration only.
 */
export const DEFAULT_PREFERENCES: Preferences = {
  billReminders: true,
  reminderDaysBefore: 7,
  incidentAlerts: true,
  purchaseAlerts: true,
  aiRecommendations: true,
};

export const STATE_VERSION = 1;

export function emptyState(): AppState {
  return {
    version: STATE_VERSION,
    business: null,
    preferences: { ...DEFAULT_PREFERENCES },
    meters: [],
    bills: [],
    transactions: [],
    incidents: [],
    impacts: [],
    notifications: [],
    messages: [],
    activity: [],
    aiInsight: null,
  };
}

export function buildDemoState(now = new Date()): AppState {
  const daysAgo = (d: number, h = 9, m = 0) => {
    const x = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, h, m);
    return x.toISOString();
  };
  const dateIn = (d: number) => toDateInput(new Date(now.getFullYear(), now.getMonth(), now.getDate() + d));
  const monthStart = (back: number) => toDateInput(new Date(now.getFullYear(), now.getMonth() - back, 1));
  const monthEnd = (back: number) => toDateInput(new Date(now.getFullYear(), now.getMonth() - back + 1, 0));

  const business = {
    id: "demo-business-khanyisa",
    name: "Khanyisa Corner Store",
    category: "Spaza Shop" as const,
    address: "Shop 3, 14 Masakhane Street, Orlando East",
    city: "Johannesburg",
    province: "Gauteng",
    ownerName: "Thandeka Mokoena (fictional)",
    email: "owner@khanyisa-demo.example",
    phone: "+27 00 000 0000",
    electricityMeter: "DEMO-METER-001",
    waterAccount: "DEMO-WATER-001",
    hourlyRevenue: 420,
    tradingHours: "Mon–Sat 07:00–20:00, Sun 08:00–14:00",
    isDemo: true,
    createdAt: daysAgo(190),
  };

  const meters: Meter[] = [
    {
      id: "demo-meter-1",
      meterNumber: "DEMO-METER-001",
      label: "Main shop meter",
      provider: "City Power (demo)",
      validation: "valid",
      validationMode: "simulation",
      supportInfo: "Simulated: prepaid STS meter, supported for vending in simulation mode.",
      lastValidatedAt: daysAgo(40),
      createdAt: daysAgo(190),
    },
    {
      id: "demo-meter-2",
      meterNumber: "DEMO-METER-FAIL",
      label: "Back-room storage meter",
      provider: "City Power (demo)",
      validation: "unverified",
      createdAt: daysAgo(20),
    },
  ];

  const bill = (
    id: string,
    utilityType: UtilityBill["utilityType"],
    provider: string,
    accountNumber: string,
    back: number,
    amount: number,
    dueDate: string,
    status: UtilityBill["status"],
    notes?: string,
  ): UtilityBill => ({
    id,
    utilityType,
    provider,
    accountNumber,
    periodStart: monthStart(back),
    periodEnd: monthEnd(back),
    amount,
    dueDate,
    status,
    notes,
    createdAt: daysAgo(back * 30),
    updatedAt: status === "pending_verification" ? daysAgo(9) : daysAgo(Math.max(back * 30 - 20, 1)),
  });

  const bills: UtilityBill[] = [
    bill("demo-bill-e1", "electricity", "City of Johannesburg (demo)", "DEMO-ELEC-ACC-001", 4, 1984.5, dateIn(-95), "paid"),
    bill("demo-bill-e2", "electricity", "City of Johannesburg (demo)", "DEMO-ELEC-ACC-001", 3, 2140.0, dateIn(-65), "paid"),
    bill("demo-bill-e3", "electricity", "City of Johannesburg (demo)", "DEMO-ELEC-ACC-001", 2, 2385.2, dateIn(-35), "paid"),
    bill("demo-bill-e4", "electricity", "City of Johannesburg (demo)", "DEMO-ELEC-ACC-001", 1, 2612.4, dateIn(-5), "unpaid", "Back-room cold storage on conventional metering. Amount higher due to extra freezer."),
    bill("demo-bill-w1", "water", "Johannesburg Water (demo)", "DEMO-WATER-001", 2, 640.0, dateIn(-24), "paid"),
    bill("demo-bill-w2", "water", "Johannesburg Water (demo)", "DEMO-WATER-001", 1, 712.8, dateIn(6), "unpaid", "Includes estimated reading — query if actual reading differs."),
    bill("demo-bill-s1", "sanitation", "Pikitup (demo)", "DEMO-REFUSE-001", 1, 285.0, dateIn(-12), "pending_verification", "Paid at retail store; proof of payment kept in file."),
    bill("demo-bill-r1", "rates", "City of Johannesburg (demo)", "DEMO-RATES-001", 1, 1050.0, dateIn(-16), "paid"),
  ];

  const tx = (id: string, d: number, amount: number, status: ElectricityTransaction["status"], meter = "DEMO-METER-001", failureReason?: string): ElectricityTransaction => ({
    id,
    meterNumber: meter,
    amount,
    status,
    mode: "simulation",
    simulationReference: status === "successful" ? `SIM-DEMO-${id.slice(-4).toUpperCase()}` : undefined,
    estimatedUnitsKwh: status === "successful" ? Math.round((amount / 3.42) * 10) / 10 : undefined,
    failureReason,
    source: "demo_seed",
    createdAt: daysAgo(d, 8, 15),
    updatedAt: daysAgo(d, 8, 16),
  });
  const transactions: ElectricityTransaction[] = [
    tx("demo-tx-0001", 170, 600, "successful"),
    tx("demo-tx-0002", 158, 650, "successful"),
    tx("demo-tx-0003", 146, 600, "successful"),
    tx("demo-tx-0004", 133, 700, "successful"),
    tx("demo-tx-0005", 121, 650, "successful"),
    tx("demo-tx-0006", 109, 700, "successful"),
    tx("demo-tx-0007", 97, 750, "successful"),
    tx("demo-tx-0008", 85, 700, "successful"),
    tx("demo-tx-0009", 73, 800, "successful"),
    tx("demo-tx-0010", 61, 750, "successful"),
    tx("demo-tx-0011", 49, 850, "successful"),
    tx("demo-tx-0012", 37, 800, "successful"),
    tx("demo-tx-0013", 26, 900, "successful"),
    tx("demo-tx-0014", 13, 250, "failed", "DEMO-METER-FAIL", "Simulated: meter not supported for vending"),
    tx("demo-tx-0015", 13, 900, "successful"),
    tx("demo-tx-0016", 4, 500, "cancelled"),
    tx("demo-tx-0017", 3, 850, "successful"),
  ];

  const incidents: Incident[] = [
    {
      id: "demo-inc-outage-1",
      type: "electricity_outage",
      title: "Unplanned power outage — transformer fault",
      location: "Masakhane Street & surrounding block, Orlando East",
      occurredAt: daysAgo(1, 10, 30),
      description:
        "Power went off at about 10:30 and only returned at 20:00. Neighbours report the local transformer was sparking. Both fridges and the chest freezer were off for the whole day; the card machine died at 13:00 so only cash sales were possible.",
      severity: "high",
      durationHours: 9.5,
      affectedActivities: ["Refrigeration & cold stock", "Card / mobile payments", "Lighting & trading hours"],
      status: "submitted",
      municipalReference: "DEMO-CP-118734",
      referenceSource: "owner_supplied",
      createdAt: daysAgo(1, 21, 0),
      updatedAt: daysAgo(1, 21, 5),
    },
    {
      id: "demo-inc-water-1",
      type: "water_interruption",
      title: "No water supply for 14 hours",
      location: "14 Masakhane Street, Orlando East",
      occurredAt: daysAgo(6, 6, 0),
      description:
        "Taps ran dry from 06:00 until 20:00 with no prior notice. Had to buy bottled water for hand-washing and could not clean the food-prep area properly.",
      severity: "medium",
      durationHours: 14,
      affectedActivities: ["Cleaning & hygiene", "Food preparation"],
      status: "submitted",
      createdAt: daysAgo(6, 21, 0),
      updatedAt: daysAgo(6, 21, 0),
    },
    {
      id: "demo-inc-pothole-1",
      type: "pothole",
      title: "Large pothole blocking delivery bay",
      location: "In front of 14 Masakhane Street (delivery bay)",
      occurredAt: daysAgo(12, 14, 0),
      description:
        "Pothole roughly 1.2 m wide and deep enough to damage tyres, directly in front of the shop's delivery bay. Supplier trucks now park down the road and stock is carried by hand.",
      severity: "medium",
      durationHours: 0,
      affectedActivities: ["Deliveries & stock collection", "Customer access to premises"],
      photoUrl: "/demo/sample-pothole.jpg",
      status: "pending_submission",
      createdAt: daysAgo(12, 15, 0),
      updatedAt: daysAgo(12, 15, 0),
    },
    {
      id: "demo-inc-outage-2",
      type: "electricity_outage",
      title: "Evening outage — 3 hours",
      location: "Orlando East",
      occurredAt: daysAgo(9, 17, 0),
      description: "Power off from 17:00 to 20:00 during the busiest trading period. Closed early.",
      severity: "medium",
      durationHours: 3,
      affectedActivities: ["Lighting & trading hours", "Card / mobile payments"],
      status: "resolved",
      municipalReference: "DEMO-CP-117902",
      referenceSource: "owner_supplied",
      createdAt: daysAgo(9, 20, 30),
      updatedAt: daysAgo(8, 9, 0),
      resolvedAt: daysAgo(8, 9, 0),
    },
    {
      id: "demo-inc-outage-3",
      type: "electricity_outage",
      title: "Scheduled maintenance outage",
      location: "Orlando East",
      occurredAt: daysAgo(21, 9, 0),
      description: "Scheduled maintenance outage; ran 4 hours, longer than the 2 hours announced.",
      severity: "low",
      durationHours: 4,
      affectedActivities: ["Refrigeration & cold stock", "Card / mobile payments"],
      status: "resolved",
      createdAt: daysAgo(21, 14, 0),
      updatedAt: daysAgo(21, 14, 0),
      resolvedAt: daysAgo(21, 14, 0),
    },
    {
      id: "demo-inc-sewer-1",
      type: "sewer",
      title: "Sewer overflow at street drain",
      location: "Corner Masakhane & Mthembu Streets",
      occurredAt: daysAgo(41, 8, 0),
      description: "Sewage overflowing from the street drain next to the shop entrance for two days.",
      severity: "high",
      durationHours: 6,
      affectedActivities: ["Customer access to premises", "Cleaning & hygiene"],
      status: "resolved",
      municipalReference: "DEMO-JW-55210",
      referenceSource: "owner_supplied",
      createdAt: daysAgo(41, 9, 0),
      updatedAt: daysAgo(37, 12, 0),
      resolvedAt: daysAgo(37, 12, 0),
    },
  ];

  const impact = (
    id: string,
    incidentId: string,
    d: number,
    input: Omit<Parameters<typeof calculateImpact>[0], never> & { notes?: string },
    disruptionType: ImpactRecord["disruptionType"],
  ): ImpactRecord => {
    const r = calculateImpact(input);
    return {
      id,
      incidentId,
      disruptionType,
      durationHours: input.durationHours,
      hourlyRevenue: input.hourlyRevenue,
      missedSales: input.missedSales,
      missedSalesOverlap: input.missedSalesOverlap,
      damagedStock: input.damagedStock,
      additionalExpenses: input.additionalExpenses,
      otherLosses: input.otherLosses,
      revenueLoss: r.revenueLoss,
      totalImpact: r.totalImpact,
      notes: input.notes,
      createdAt: daysAgo(d, 21, 30),
    };
  };

  const impacts: ImpactRecord[] = [
    impact("demo-imp-1", "demo-inc-outage-1", 1, {
      durationHours: 9.5, hourlyRevenue: 420, missedSales: 0, missedSalesOverlap: true,
      damagedStock: 2850, additionalExpenses: 480, otherLosses: 0,
      notes: "Dairy, polony and frozen chicken discarded. Bought 6 bags of ice and paid R300 to charge phones/card machine at neighbour's generator.",
    }, "electricity_outage"),
    impact("demo-imp-2", "demo-inc-water-1", 6, {
      durationHours: 14, hourlyRevenue: 60, missedSales: 0, missedSalesOverlap: true,
      damagedStock: 0, additionalExpenses: 260, otherLosses: 0,
      notes: "Couldn't sell vetkoek/food items without running water (approx. R60/h). Bought bottled water.",
    }, "water_interruption"),
    impact("demo-imp-3", "demo-inc-outage-2", 9, {
      durationHours: 3, hourlyRevenue: 520, missedSales: 0, missedSalesOverlap: true,
      damagedStock: 0, additionalExpenses: 0, otherLosses: 0,
      notes: "Peak evening trade lost.",
    }, "electricity_outage"),
    impact("demo-imp-4", "demo-inc-outage-3", 21, {
      durationHours: 4, hourlyRevenue: 300, missedSales: 0, missedSalesOverlap: true,
      damagedStock: 380, additionalExpenses: 0, otherLosses: 0,
    }, "electricity_outage"),
    impact("demo-imp-5", "demo-inc-sewer-1", 41, {
      durationHours: 6, hourlyRevenue: 250, missedSales: 0, missedSalesOverlap: true,
      damagedStock: 0, additionalExpenses: 150, otherLosses: 0,
      notes: "Customers avoided entrance; bought disinfectant.",
    }, "sewer"),
  ];

  const log = (id: string, incidentId: string | undefined, entityType: ActivityLog["entityType"], entityId: string, action: string, description: string, at: string, actor: ActivityLog["actor"] = "owner"): ActivityLog => ({
    id, incidentId, entityType, entityId, action, description, actor, createdAt: at,
  });
  const activity: ActivityLog[] = [
    log("demo-act-1", "demo-inc-outage-1", "incident", "demo-inc-outage-1", "created", "Incident reported by owner", daysAgo(1, 21, 0)),
    log("demo-act-2", "demo-inc-outage-1", "impact", "demo-imp-1", "impact_saved", "Estimated impact of R7 320,00 saved", daysAgo(1, 21, 30)),
    log("demo-act-3", "demo-inc-outage-1", "incident", "demo-inc-outage-1", "status_changed", "Marked as submitted — owner lodged complaint by phone and supplied reference DEMO-CP-118734", daysAgo(1, 21, 5)),
    log("demo-act-4", "demo-inc-water-1", "incident", "demo-inc-water-1", "created", "Incident reported by owner", daysAgo(6, 21, 0)),
    log("demo-act-5", "demo-inc-water-1", "incident", "demo-inc-water-1", "status_changed", "Marked as submitted — no reference number received", daysAgo(6, 21, 0)),
    log("demo-act-6", "demo-inc-pothole-1", "incident", "demo-inc-pothole-1", "created", "Incident reported with photo; complaint pending submission", daysAgo(12, 15, 0)),
    log("demo-act-7", "demo-inc-outage-2", "incident", "demo-inc-outage-2", "created", "Incident reported by owner", daysAgo(9, 20, 30)),
    log("demo-act-8", "demo-inc-outage-2", "incident", "demo-inc-outage-2", "status_changed", "Marked as resolved", daysAgo(8, 9, 0)),
    log("demo-act-9", "demo-inc-outage-3", "incident", "demo-inc-outage-3", "created", "Incident recorded after power returned", daysAgo(21, 14, 0)),
    log("demo-act-10", "demo-inc-sewer-1", "incident", "demo-inc-sewer-1", "created", "Incident reported by owner", daysAgo(41, 9, 0)),
    log("demo-act-11", "demo-inc-sewer-1", "incident", "demo-inc-sewer-1", "status_changed", "Marked as acknowledged — reference DEMO-JW-55210 supplied by owner", daysAgo(40, 10, 0)),
    log("demo-act-12", "demo-inc-sewer-1", "incident", "demo-inc-sewer-1", "status_changed", "Marked as resolved", daysAgo(37, 12, 0)),
  ];

  return {
    ...emptyState(),
    business,
    meters,
    bills,
    transactions,
    incidents,
    impacts,
    activity,
  };
}
