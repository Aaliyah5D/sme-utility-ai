"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildDemoState, DEFAULT_PREFERENCES, emptyState, STATE_VERSION } from "../demo/seed";
import type { AppState, Business, CollectionKey, Preferences } from "../types";
import { storageKey } from "./storage-keys";

// ── Local (browser) persistence ─────────────────────────────

export function loadLocal(mode: "demo" | "local"): AppState | null {
  try {
    const raw = localStorage.getItem(storageKey(mode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppState;
    if (parsed.version !== STATE_VERSION) return null;
    return { ...emptyState(), ...parsed, preferences: { ...DEFAULT_PREFERENCES, ...parsed.preferences } };
  } catch {
    return null;
  }
}

/** Returns false when the browser storage quota is exceeded. */
export function saveLocal(mode: "demo" | "local", state: AppState): boolean {
  try {
    localStorage.setItem(storageKey(mode), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function freshDemoState(): AppState {
  const s = buildDemoState();
  saveLocal("demo", s);
  return s;
}

// ── Supabase persistence ────────────────────────────────────

export const TABLES: Record<CollectionKey, string> = {
  meters: "electricity_meters",
  bills: "utility_bills",
  transactions: "electricity_transactions",
  incidents: "incidents",
  impacts: "impact_records",
  notifications: "notifications",
  messages: "ai_messages",
  activity: "activity_logs",
};

const camelToSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const snakeToCamel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

export function toRow(obj: object, businessId: string): Record<string, unknown> {
  const row: Record<string, unknown> = { business_id: businessId };
  for (const [k, v] of Object.entries(obj)) row[camelToSnake(k)] = v === undefined ? null : v;
  return row;
}

export function fromRow<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (k === "business_id" || k === "owner_id") continue;
    if (v === null) continue;
    out[snakeToCamel(k)] = v;
  }
  return out as T;
}

export function businessToRow(b: Business, prefs: Preferences, ownerId: string) {
  return {
    id: b.id,
    owner_id: ownerId,
    name: b.name,
    category: b.category,
    address: b.address,
    city: b.city,
    province: b.province,
    owner_name: b.ownerName,
    email: b.email,
    phone: b.phone,
    electricity_meter: b.electricityMeter ?? null,
    water_account: b.waterAccount ?? null,
    hourly_revenue: b.hourlyRevenue,
    trading_hours: b.tradingHours,
    preferences: prefs,
    created_at: b.createdAt,
  };
}

export async function loadFromSupabase(sb: SupabaseClient): Promise<AppState | "no_business" | "no_user"> {
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return "no_user";
  const { data: biz, error } = await sb.from("businesses").select("*").eq("owner_id", auth.user.id).limit(1).maybeSingle();
  if (error) throw error;
  if (!biz) return "no_business";

  const state = emptyState();
  const { preferences, ai_insight, ...rest } = biz as Record<string, unknown>;
  state.business = { ...fromRow<Business>(rest), isDemo: false };
  state.preferences = { ...DEFAULT_PREFERENCES, ...((preferences as Preferences) ?? {}) };
  state.aiInsight = (ai_insight as AppState["aiInsight"]) ?? null;

  const keys = Object.keys(TABLES) as CollectionKey[];
  const results = await Promise.all(
    keys.map((k) => sb.from(TABLES[k]).select("*").eq("business_id", biz.id).order("created_at", { ascending: false }).limit(500)),
  );
  results.forEach((res, i) => {
    if (res.error) throw res.error;
    (state as unknown as Record<string, unknown>)[keys[i]] = (res.data ?? []).map((r) => fromRow(r));
  });
  return state;
}

export interface SupabaseWriter {
  upsert(key: CollectionKey, item: object): Promise<void>;
  remove(key: CollectionKey, id: string): Promise<void>;
  removeMany(key: CollectionKey, ids: string[]): Promise<void>;
  saveBusiness(b: Business, prefs: Preferences, insight?: AppState["aiInsight"]): Promise<void>;
}

export function supabaseWriter(sb: SupabaseClient, businessId: string): SupabaseWriter {
  const check = (e: { message: string } | null) => {
    if (e) throw new Error(e.message);
  };
  return {
    async upsert(key, item) {
      const { error } = await sb.from(TABLES[key]).upsert(toRow(item, businessId));
      check(error);
    },
    async remove(key, id) {
      const { error } = await sb.from(TABLES[key]).delete().eq("id", id);
      check(error);
    },
    async removeMany(key, ids) {
      if (!ids.length) return;
      const { error } = await sb.from(TABLES[key]).delete().in("id", ids);
      check(error);
    },
    async saveBusiness(b, prefs, insight) {
      const { data: auth } = await sb.auth.getUser();
      if (!auth.user) throw new Error("Not signed in");
      const { error } = await sb
        .from("businesses")
        .upsert({ ...businessToRow(b, prefs, auth.user.id), ai_insight: insight ?? null });
      check(error);
    },
  };
}
