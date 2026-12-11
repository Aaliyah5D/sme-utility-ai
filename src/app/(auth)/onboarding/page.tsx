"use client";

import { BusinessForm, type BusinessFormValues } from "@/components/business-form";
import { emptyState } from "@/lib/demo/seed";
import { readModeCookie } from "@/lib/mode";
import { businessToRow, saveLocal } from "@/lib/store/persistence";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import type { Business, Meter } from "@/lib/types";
import { newId, nowIso } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useStorageValue } from "@/lib/client/use-storage";
import { toast } from "sonner";

export default function OnboardingPage() {
  const router = useRouter();
  const raw = useStorageValue("session", "sug:onboarding");
  const initial = useMemo<Partial<Business> | null>(() => {
    if (raw === undefined) return null; // server render
    try {
      return JSON.parse(raw ?? "{}");
    } catch {
      return {};
    }
  }, [raw]);
  const [busy, setBusy] = useState(false);

  const finish = async (v: BusinessFormValues) => {
    const business: Business = { id: newId(), ...v, isDemo: false, createdAt: nowIso() };
    const meters: Meter[] = v.electricityMeter
      ? [{ id: newId(), meterNumber: v.electricityMeter.toUpperCase(), label: "Main meter", provider: "Municipal prepaid", validation: "unverified", createdAt: nowIso() }]
      : [];
    setBusy(true);
    try {
      if (readModeCookie() === "local") {
        if (!saveLocal("local", { ...emptyState(), business, meters })) throw new Error("Browser storage unavailable");
      } else {
        const sb = getSupabaseBrowser();
        const { data: auth } = (await sb?.auth.getUser()) ?? { data: { user: null } };
        if (!sb || !auth.user) throw new Error("Please sign in again");
        const s = emptyState();
        const { error } = await sb.from("businesses").insert(businessToRow(business, s.preferences, auth.user.id));
        if (error) throw new Error(error.message);
        const accounts: { business_id: string; utility_type: string; account_number: string; label: string }[] = [];
        if (v.electricityMeter) accounts.push({ business_id: business.id, utility_type: "electricity", account_number: v.electricityMeter, label: "Prepaid meter" });
        if (v.waterAccount) accounts.push({ business_id: business.id, utility_type: "water", account_number: v.waterAccount, label: "Water account" });
        if (accounts.length) await sb.from("utility_accounts").insert(accounts);
        for (const m of meters) await sb.from("electricity_meters").insert({ id: m.id, business_id: business.id, meter_number: m.meterNumber, label: m.label, provider: m.provider, validation: m.validation, created_at: m.createdAt });
      }
      sessionStorage.removeItem("sug:onboarding");
      toast.success(`Welcome, ${v.ownerName.split(" ")[0]}!`, { description: "Your business is set up." });
      router.replace("/dashboard");
    } catch (e) {
      toast.error("Could not save your business", { description: e instanceof Error ? e.message : undefined });
      setBusy(false);
    }
  };

  return (
    <div className="animate-fade-up py-4">
      <p className="text-xs font-bold uppercase tracking-wider text-brand-700">Business onboarding</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-navy-900">Tell us about your business</h1>
      <p className="mb-8 mt-2 text-sm text-slate-500">Guardian uses this to track your bills, prepare complaints and estimate the cost of disruptions.</p>
      {initial && <BusinessForm initial={initial} submitLabel="Finish setup" onSubmit={finish} busy={busy} step />}
    </div>
  );
}
