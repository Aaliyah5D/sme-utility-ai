import { round2 } from "../utils";

/**
 * Deterministic financial-impact engine. Grok never does this arithmetic:
 * both the UI and the AI tool call this function.
 */
export interface ImpactInput {
  durationHours: number;
  hourlyRevenue: number;
  missedSales: number;
  /**
   * true  = missed sales describe the same lost trading as hours × hourly revenue
   *         (count the loss once, using the larger of the two estimates).
   * false = missed sales are additional (e.g. a lost bulk order).
   */
  missedSalesOverlap: boolean;
  damagedStock: number;
  additionalExpenses: number;
  otherLosses: number;
}

export interface ImpactLine {
  label: string;
  amount: number;
  explanation: string;
  counted: boolean;
}

export interface ImpactResult {
  revenueLoss: number; // hours × hourly revenue
  salesLoss: number; // trading loss actually counted (revenue + missed sales, de-duplicated)
  damagedStock: number;
  additionalExpenses: number;
  otherLosses: number;
  totalImpact: number;
  lines: ImpactLine[];
  warnings: string[];
}

const clean = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export function calculateImpact(raw: ImpactInput): ImpactResult {
  const hours = clean(raw.durationHours);
  const rate = clean(raw.hourlyRevenue);
  const missed = clean(raw.missedSales);
  const stock = clean(raw.damagedStock);
  const extra = clean(raw.additionalExpenses);
  const other = clean(raw.otherLosses);
  const warnings: string[] = [];

  const revenueLoss = round2(hours * rate);
  let salesLoss: number;
  const lines: ImpactLine[] = [
    {
      label: "Estimated revenue loss",
      amount: revenueLoss,
      explanation: `${hours} h × ${rate.toFixed(2)} ZAR/h`,
      counted: true,
    },
  ];

  if (missed > 0 && raw.missedSalesOverlap) {
    salesLoss = Math.max(revenueLoss, missed);
    const missedIsLarger = missed > revenueLoss;
    lines[0].counted = !missedIsLarger;
    lines.push({
      label: "Missed sales (same loss)",
      amount: missed,
      explanation: missedIsLarger
        ? "Describes the same lost trading; used instead of the hourly estimate because it is higher"
        : "Describes the same lost trading; not added again to avoid double-counting",
      counted: missedIsLarger,
    });
    warnings.push("Missed sales overlap with hourly revenue loss — the loss is counted once.");
  } else if (missed > 0) {
    salesLoss = round2(revenueLoss + missed);
    lines.push({
      label: "Additional missed sales",
      amount: missed,
      explanation: "Separate from hourly trading (e.g. a cancelled order)",
      counted: true,
    });
  } else {
    salesLoss = revenueLoss;
  }

  lines.push(
    { label: "Damaged stock", amount: stock, explanation: "Stock value written off", counted: true },
    { label: "Additional expenses", amount: extra, explanation: "Fuel, ice, water, transport etc.", counted: true },
    { label: "Other operational losses", amount: other, explanation: "Any other cost caused by the disruption", counted: true },
  );

  if (hours > 72) warnings.push("Duration exceeds 72 hours — double-check the number of trading hours affected.");
  if (rate === 0 && missed === 0) warnings.push("No revenue figure supplied — the revenue component is R0.");

  const totalImpact = round2(salesLoss + stock + extra + other);
  return { revenueLoss, salesLoss: round2(salesLoss), damagedStock: stock, additionalExpenses: extra, otherLosses: other, totalImpact, lines, warnings };
}

export const ESTIMATE_DISCLAIMER =
  "These figures represent estimated business losses based on the information provided. They are not independently verified financial records.";
