"use client";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { SimulationNotice } from "@/components/ui/misc";
import { enterDemo } from "@/lib/client/enter";
import { setModeCookie } from "@/lib/mode";
import { loadLocal } from "@/lib/store/persistence";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { PlayCircle } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { useStorageValue } from "@/lib/client/use-storage";
import { storageKey } from "@/lib/store/storage-keys";
import { toast } from "sonner";
import { z } from "zod";

const schema = z.object({ email: z.string().trim().email("Enter a valid email"), password: z.string().min(8, "At least 8 characters") });

function SignInInner() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/dashboard";
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const localRaw = useStorageValue("local", storageKey("local"));
  const hasLocal = useMemo(() => (localRaw ? Boolean(loadLocal("local")?.business) : false), [localRaw]);

  const demo = () => router.push(enterDemo());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = schema.safeParse(form);
    if (!p.success) return setErrors(Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
    setErrors({});
    const sb = getSupabaseBrowser();
    if (!sb) return;
    setBusy(true);
    const { error } = await sb.auth.signInWithPassword(p.data);
    setBusy(false);
    if (error) return toast.error("Sign-in failed", { description: error.message });
    setModeCookie("supabase");
    router.push(next);
  };

  return (
    <div className="animate-fade-up">
      <h1 className="text-3xl font-bold tracking-tight text-navy-900">Welcome back</h1>
      <p className="mt-2 text-sm text-slate-500">Sign in to manage your utilities, incidents and losses.</p>

      <button onClick={demo} className="group mt-8 flex w-full items-center gap-4 rounded-2xl border-2 border-brand-500 bg-brand-50 p-4 text-left transition hover:bg-brand-100">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-white"><PlayCircle className="h-6 w-6" /></span>
        <span className="flex-1">
          <span className="flex items-center gap-2 text-base font-bold text-navy-900">Enter DEMO MODE <span className="rounded bg-alert px-1.5 py-0.5 text-[10px] font-bold uppercase text-navy-900">No account</span></span>
          <span className="mt-0.5 block text-xs text-slate-600">Explore with Khanyisa Corner Store — a fictional Johannesburg spaza shop with preloaded data.</span>
        </span>
      </button>

      <div className="my-8 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-navy-100" />or sign in to your business<span className="h-px flex-1 bg-navy-100" /></div>

      {isSupabaseConfigured ? (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Email" htmlFor="si-email" error={errors.email}>
            <Input id="si-email" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} aria-invalid={!!errors.email} />
          </Field>
          <Field label="Password" htmlFor="si-pass" error={errors.password}>
            <Input id="si-pass" type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} aria-invalid={!!errors.password} />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={busy}>Sign in</Button>
        </form>
      ) : (
        <div className="space-y-4">
          <SimulationNotice>
            Cloud accounts need Supabase, which isn&apos;t configured on this deployment. You can create a <strong>local workspace</strong> instead — your data stays in this browser only.
          </SimulationNotice>
          {hasLocal && (
            <Button className="w-full" size="lg" variant="navy" onClick={() => { setModeCookie("local"); router.push("/dashboard"); }}>
              Continue to my local workspace
            </Button>
          )}
        </div>
      )}
      <p className="mt-6 text-center text-sm text-slate-500">
        New to SME Utility Guardian? <Link href="/register" className="font-semibold text-brand-700 hover:underline">Create an account</Link>
      </p>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense>
      <SignInInner />
    </Suspense>
  );
}
