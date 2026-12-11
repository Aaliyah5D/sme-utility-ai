import { z } from "zod";
import { DEFAULT_PREFERENCES, emptyState } from "../demo/seed";
import type { AppState, Business, ElectricityTransaction, ImpactRecord, Incident, Meter, UtilityBill } from "../types";

/**
 * The business context the browser sends with each AI request. Photos and
 * other bulky/sensitive fields are stripped (POPIA: minimum necessary data).
 */
export interface BusinessSnapshot {
  business: Omit<Business, "email" | "phone">;
  meters: Meter[];
  bills: UtilityBill[];
  transactions: ElectricityTransaction[];
  incidents: (Omit<Incident, "photoUrl" | "complaintReport"> & { hasPhoto: boolean; hasComplaintReport: boolean })[];
  impacts: ImpactRecord[];
}

export function buildSnapshot(state: AppState): BusinessSnapshot {
  // Contact details are not needed by the model, so they are never sent.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { email, phone, ...business } = state.business!;
  return {
    business,
    meters: state.meters.slice(0, 10),
    bills: state.bills.slice(0, 60),
    transactions: [...state.transactions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30),
    incidents: state.incidents.slice(0, 60).map((i) => {
      const { photoUrl, complaintReport, ...rest } = i;
      return { ...rest, hasPhoto: Boolean(photoUrl), hasComplaintReport: Boolean(complaintReport) };
    }),
    impacts: state.impacts.slice(0, 60),
  };
}

const rec = z.record(z.string(), z.unknown());
export const snapshotSchema = z.object({
  business: rec,
  meters: z.array(rec).max(10),
  bills: z.array(rec).max(60),
  transactions: z.array(rec).max(30),
  incidents: z.array(rec).max(60),
  impacts: z.array(rec).max(60),
});

/** Rebuild an AppState from a snapshot so the shared engines can run server-side. */
export function snapshotToState(s: z.infer<typeof snapshotSchema>): AppState {
  const st = emptyState();
  st.business = { ...(s.business as unknown as Omit<Business, "email" | "phone">), email: "", phone: "" };
  st.preferences = { ...DEFAULT_PREFERENCES };
  st.meters = s.meters as unknown as Meter[];
  st.bills = s.bills as unknown as UtilityBill[];
  st.transactions = s.transactions as unknown as ElectricityTransaction[];
  st.incidents = s.incidents as unknown as Incident[];
  st.impacts = s.impacts as unknown as ImpactRecord[];
  return st;
}
