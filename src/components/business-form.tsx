"use client";

import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { BUSINESS_CATEGORIES, PROVINCES, type Business } from "@/lib/types";
import { useState } from "react";
import { z } from "zod";

export const businessSchema = z.object({
  name: z.string().trim().min(2, "Enter your business name").max(100),
  category: z.enum(BUSINESS_CATEGORIES),
  address: z.string().trim().min(3, "Enter the street address").max(160),
  city: z.string().trim().min(2, "Enter the town or city").max(80),
  province: z.enum(PROVINCES, { message: "Choose a province" }),
  ownerName: z.string().trim().min(2, "Enter the owner's name").max(100),
  email: z.string().trim().email("Enter a valid email address").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^(\+27|0)[\d\s-]{8,13}$/, "Use a South African number, e.g. 071 234 5678 or +27 71 234 5678"),
  electricityMeter: z.string().trim().max(24).regex(/^[A-Za-z0-9-]*$/, "Letters, digits and dashes only").optional(),
  waterAccount: z.string().trim().max(40).optional(),
  hourlyRevenue: z.coerce.number({ message: "Enter a number" }).min(0, "Can't be negative").max(1_000_000),
  tradingHours: z.string().trim().max(120),
});

export type BusinessFormValues = z.infer<typeof businessSchema>;

type Raw = Record<keyof BusinessFormValues, string>;

const toRaw = (b?: Partial<Business>): Raw => ({
  name: b?.name ?? "",
  category: b?.category ?? "Spaza Shop",
  address: b?.address ?? "",
  city: b?.city ?? "",
  province: b?.province ?? "Gauteng",
  ownerName: b?.ownerName ?? "",
  email: b?.email ?? "",
  phone: b?.phone ?? "",
  electricityMeter: b?.electricityMeter ?? "",
  waterAccount: b?.waterAccount ?? "",
  hourlyRevenue: b?.hourlyRevenue !== undefined ? String(b.hourlyRevenue) : "",
  tradingHours: b?.tradingHours ?? "",
});

export function BusinessForm({ initial, submitLabel, onSubmit, busy, step }: { initial?: Partial<Business>; submitLabel: string; onSubmit: (v: BusinessFormValues) => void | Promise<void>; busy?: boolean; step?: boolean }) {
  const [raw, setRaw] = useState<Raw>(() => toRaw(initial));
  const [errors, setErrors] = useState<Partial<Record<keyof Raw, string>>>({});
  const set = (k: keyof Raw) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setRaw((r) => ({ ...r, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = businessSchema.safeParse({ ...raw, electricityMeter: raw.electricityMeter || undefined, waterAccount: raw.waterAccount || undefined });
    if (!p.success) {
      setErrors(Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({});
    void onSubmit(p.data);
  };

  const err = (k: keyof Raw) => errors[k];
  const section = "text-[11px] font-bold uppercase tracking-wider text-brand-700 sm:col-span-2";

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
      <p className={section}>{step ? "1 · " : ""}Your business</p>
      <Field label="Business name" htmlFor="bf-name" error={err("name")}>
        <Input id="bf-name" value={raw.name} onChange={set("name")} aria-invalid={!!err("name")} autoComplete="organization" />
      </Field>
      <Field label="Business category" htmlFor="bf-cat">
        <Select id="bf-cat" value={raw.category} onChange={set("category")}>
          {BUSINESS_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </Select>
      </Field>
      <Field label="Street address" htmlFor="bf-addr" error={err("address")} className="sm:col-span-2">
        <Input id="bf-addr" value={raw.address} onChange={set("address")} aria-invalid={!!err("address")} autoComplete="street-address" />
      </Field>
      <Field label="Town / city" htmlFor="bf-city" error={err("city")}>
        <Input id="bf-city" value={raw.city} onChange={set("city")} aria-invalid={!!err("city")} autoComplete="address-level2" />
      </Field>
      <Field label="Province" htmlFor="bf-prov" error={err("province")}>
        <Select id="bf-prov" value={raw.province} onChange={set("province")}>
          {PROVINCES.map((p) => <option key={p}>{p}</option>)}
        </Select>
      </Field>

      <p className={section}>{step ? "2 · " : ""}Contact</p>
      <Field label="Owner's name" htmlFor="bf-owner" error={err("ownerName")}>
        <Input id="bf-owner" value={raw.ownerName} onChange={set("ownerName")} aria-invalid={!!err("ownerName")} autoComplete="name" />
      </Field>
      <Field label="Contact email" htmlFor="bf-email" error={err("email")}>
        <Input id="bf-email" type="email" value={raw.email} onChange={set("email")} aria-invalid={!!err("email")} autoComplete="email" />
      </Field>
      <Field label="Business contact number" htmlFor="bf-phone" error={err("phone")}>
        <Input id="bf-phone" type="tel" value={raw.phone} onChange={set("phone")} aria-invalid={!!err("phone")} autoComplete="tel" placeholder="071 234 5678" />
      </Field>
      <Field label="Trading hours" htmlFor="bf-hours" optional>
        <Input id="bf-hours" value={raw.tradingHours} onChange={set("tradingHours")} placeholder="Mon–Sat 07:00–19:00" />
      </Field>

      <p className={section}>{step ? "3 · " : ""}Utilities & trading</p>
      <Field label="Prepaid electricity meter number" htmlFor="bf-meter" error={err("electricityMeter")} optional>
        <Input id="bf-meter" value={raw.electricityMeter} onChange={set("electricityMeter")} className="font-mono" aria-invalid={!!err("electricityMeter")} />
      </Field>
      <Field label="Water account number" htmlFor="bf-water" optional>
        <Input id="bf-water" value={raw.waterAccount} onChange={set("waterAccount")} className="font-mono" />
      </Field>
      <Field label="Average revenue per trading hour (ZAR)" htmlFor="bf-rev" error={err("hourlyRevenue")} hint="Used as the default when estimating disruption losses. A rough figure is fine." className="sm:col-span-2">
        <Input id="bf-rev" type="number" min={0} inputMode="decimal" value={raw.hourlyRevenue} onChange={set("hourlyRevenue")} aria-invalid={!!err("hourlyRevenue")} />
      </Field>
      <p className="rounded-xl bg-navy-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-600 sm:col-span-2">
        <strong>Privacy (POPIA):</strong> we only collect what&apos;s needed to manage your utilities. Your email and phone number are never sent to the AI model. You can export or delete your data in Settings.
      </p>
      <div className="flex justify-end sm:col-span-2">
        <Button type="submit" loading={busy} size="lg">{submitLabel}</Button>
      </div>
    </form>
  );
}
