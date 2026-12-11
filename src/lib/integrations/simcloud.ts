import "server-only";

/**
 * SIMcloud Electricity API integration layer.
 *
 * Credentials come from SIMCLOUD_API_KEY / SIMCLOUD_BASE_URL and never leave
 * the server. The endpoint paths below are the adapter's integration points;
 * confirm them against SIMcloud's published API specification before going
 * live (see README → "SIMcloud integration").
 *
 * Without credentials every call runs in SIMULATION MODE. Simulated results
 * are always labelled `mode: "simulation"`, use SIM- prefixed identifiers and
 * never contain a real token or provider reference.
 */

export const isSimcloudConfigured = () => Boolean(process.env.SIMCLOUD_API_KEY && process.env.SIMCLOUD_BASE_URL);

const ENDPOINTS = {
  validateMeter: (meter: string) => `/meters/${encodeURIComponent(meter)}/validate`,
  purchase: () => `/electricity/purchases`,
  purchaseStatus: (ref: string) => `/electricity/purchases/${encodeURIComponent(ref)}`,
};

export interface MeterValidation {
  mode: "live" | "simulation";
  valid: boolean;
  supported: boolean;
  meterNumber: string;
  supportInfo: string;
  provider?: string;
}

export interface PurchaseResult {
  mode: "live" | "simulation";
  status: "processing" | "successful" | "failed";
  providerReference?: string;
  simulationReference?: string;
  estimatedUnitsKwh?: number;
  failureReason?: string;
  message: string;
}

/** Simulated tariff used only to estimate units in simulation mode. */
export const SIMULATED_TARIFF_PER_KWH = 3.42;

export const METER_PATTERN = /^[A-Za-z0-9-]{6,24}$/;

async function simcloudFetch(path: string, init: RequestInit = {}) {
  const base = process.env.SIMCLOUD_BASE_URL!.replace(/\/$/, "");
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.SIMCLOUD_API_KEY}`,
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, body };
}

function simulateValidation(meterNumber: string): MeterValidation {
  const m = meterNumber.toUpperCase();
  if (m.endsWith("FAIL") || m.includes("INVALID")) {
    return {
      mode: "simulation",
      valid: true,
      supported: false,
      meterNumber,
      supportInfo: "Simulated: meter format recognised but NOT supported for vending (demonstrates a failed validation).",
    };
  }
  const digitsOnly = /^\d+$/.test(m);
  if (digitsOnly && m.length !== 11 && m.length !== 13) {
    return {
      mode: "simulation",
      valid: false,
      supported: false,
      meterNumber,
      supportInfo: "Simulated: South African STS prepaid meter numbers are usually 11 or 13 digits.",
    };
  }
  return {
    mode: "simulation",
    valid: true,
    supported: true,
    meterNumber,
    provider: "Simulated municipal vendor",
    supportInfo: "Simulated: prepaid STS meter, supported for vending in simulation mode. No real meter lookup was performed.",
  };
}

export async function validateMeter(meterNumber: string): Promise<MeterValidation> {
  if (!METER_PATTERN.test(meterNumber)) {
    return { mode: isSimcloudConfigured() ? "live" : "simulation", valid: false, supported: false, meterNumber, supportInfo: "Meter numbers contain 6–24 letters, digits or dashes." };
  }
  if (!isSimcloudConfigured()) return simulateValidation(meterNumber);

  const r = await simcloudFetch(ENDPOINTS.validateMeter(meterNumber));
  if (!r.ok) {
    return { mode: "live", valid: false, supported: false, meterNumber, supportInfo: `SIMcloud returned ${r.status}; the meter could not be validated.` };
  }
  return {
    mode: "live",
    valid: Boolean(r.body.valid ?? true),
    supported: Boolean(r.body.supported ?? r.body.valid ?? false),
    meterNumber,
    provider: typeof r.body.provider === "string" ? r.body.provider : undefined,
    supportInfo: typeof r.body.message === "string" ? r.body.message : "Validated by SIMcloud.",
  };
}

/**
 * Submit a purchase. Callers MUST only invoke this after explicit owner
 * confirmation (the API route enforces `confirmed: true`).
 */
export async function submitPurchase(input: { meterNumber: string; amount: number; idempotencyKey: string }): Promise<PurchaseResult> {
  if (!isSimcloudConfigured()) {
    const validation = simulateValidation(input.meterNumber);
    await new Promise((r) => setTimeout(r, 900)); // realistic latency
    if (!validation.valid || !validation.supported) {
      return { mode: "simulation", status: "failed", failureReason: "Simulated: meter not supported for vending", message: "Simulated purchase failed. No money was spent." };
    }
    const ref = `SIM-${input.idempotencyKey.replace(/-/g, "").slice(0, 10).toUpperCase()}`;
    return {
      mode: "simulation",
      status: "successful",
      simulationReference: ref,
      estimatedUnitsKwh: Math.round((input.amount / SIMULATED_TARIFF_PER_KWH) * 10) / 10,
      message: "SIMULATED purchase completed. No real payment was made and no real token was issued.",
    };
  }

  const r = await simcloudFetch(ENDPOINTS.purchase(), {
    method: "POST",
    headers: { "Idempotency-Key": input.idempotencyKey },
    body: JSON.stringify({ meter_number: input.meterNumber, amount: input.amount, currency: "ZAR" }),
  });
  if (!r.ok) {
    return { mode: "live", status: "failed", failureReason: `SIMcloud returned ${r.status}`, message: "The provider rejected the purchase." };
  }
  const providerStatus = String(r.body.status ?? "processing").toLowerCase();
  const reference = typeof r.body.reference === "string" ? r.body.reference : undefined;
  return {
    mode: "live",
    status: providerStatus === "successful" || providerStatus === "success" ? "successful" : providerStatus === "failed" ? "failed" : "processing",
    providerReference: reference,
    failureReason: typeof r.body.reason === "string" ? r.body.reason : undefined,
    message: typeof r.body.message === "string" ? r.body.message : "Submitted to SIMcloud.",
  };
}

export async function purchaseStatus(reference: string): Promise<PurchaseResult | null> {
  if (!isSimcloudConfigured()) return null;
  const r = await simcloudFetch(ENDPOINTS.purchaseStatus(reference));
  if (!r.ok) return null;
  const s = String(r.body.status ?? "processing").toLowerCase();
  return {
    mode: "live",
    status: s === "successful" || s === "success" ? "successful" : s === "failed" ? "failed" : "processing",
    providerReference: reference,
    message: typeof r.body.message === "string" ? r.body.message : "",
  };
}
