"use client";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { SimulationNotice } from "@/components/ui/misc";
import { setModeCookie } from "@/lib/mode";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

const base = z.object({
  ownerName: z.string().trim().min(2, "Enter your name").max(100),
  email: z.string().trim().email("Enter a valid email"),
  consent: z.literal(true, { message: "Please accept to continue" }),
});
const withPassword = base.extend({ password: z.string().min(8, "At least 8 characters").max(72) });

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ ownerName: "", email: "", password: "", consent: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = (isSupabaseConfigured ? withPassword : base).safeParse(form);
    if (!p.success) return setErrors(Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
    setErrors({});
    sessionStorage.setItem("sug:onboarding", JSON.stringify({ ownerName: form.ownerName.trim(), email: form.email.trim() }));

    if (!isSupabaseConfigured) {
      setModeCookie("local");
      router.push("/onboarding");
      return;
    }
    const sb = getSupabaseBrowser()!;
    setBusy(true);
    const { data, error } = await sb.auth.signUp({ email: form.email.trim(), password: form.password, options: { data: { full_name: form.ownerName.trim() } } });
    setBusy(false);
    if (error) return toast.error("Could not create account", { description: error.message });
    if (data.session) {
      setModeCookie("supabase");
      router.push("/onboarding");
    } else {
      setCheckEmail(true);
    }
  };

  if (checkEmail) {
    return (
      <div className="text-center animate-fade-up">
        <MailCheck className="mx-auto h-12 w-12 text-brand-600" />
        <h1 className="mt-4 text-2xl font-bold">Check your email</h1>
        <p className="mt-2 text-sm text-slate-500">We sent a confirmation link to {form.email}. Confirm it, then sign in to set up your business.</p>
        <Button asChild className="mt-6"><Link href="/sign-in">Go to sign in</Link></Button>
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      <h1 className="text-3xl font-bold tracking-tight text-navy-900">Create your account</h1>
      <p className="mt-2 text-sm text-slate-500">It takes two minutes. Next, we&apos;ll set up your business profile.</p>
      {!isSupabaseConfigured && (
        <SimulationNotice className="mt-6">Supabase isn&apos;t configured on this deployment, so this creates a <strong>local workspace</strong> stored only in this browser.</SimulationNotice>
      )}
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <Field label="Your name" htmlFor="r-name" error={errors.ownerName}>
          <Input id="r-name" autoComplete="name" value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} aria-invalid={!!errors.ownerName} />
        </Field>
        <Field label="Email" htmlFor="r-email" error={errors.email}>
          <Input id="r-email" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} aria-invalid={!!errors.email} />
        </Field>
        {isSupabaseConfigured && (
          <Field label="Password" htmlFor="r-pass" error={errors.password} hint="At least 8 characters">
            <Input id="r-pass" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} aria-invalid={!!errors.password} />
          </Field>
        )}
        <div>
          <label className="flex items-start gap-2.5 text-xs text-slate-600">
            <input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} className="mt-0.5 h-4 w-4 accent-brand-600" />
            <span>I agree that SME Utility Guardian may process my business and contact information to manage my utilities, in line with POPIA. I can export or delete it at any time.</span>
          </label>
          {errors.consent && <p className="mt-1 text-xs font-medium text-critical">{errors.consent}</p>}
        </div>
        <Button type="submit" className="w-full" size="lg" loading={busy}>Create account</Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        Already have an account? <Link href="/sign-in" className="font-semibold text-brand-700 hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
