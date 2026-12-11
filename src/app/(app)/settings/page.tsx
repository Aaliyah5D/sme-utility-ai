"use client";

import { BusinessForm } from "@/components/business-form";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/dialog";
import { Field, Select, Switch } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/misc";
import { postJson } from "@/lib/client/actions";
import { useIntegrations } from "@/lib/client/use-integrations";
import { storageKey } from "@/lib/store/storage-keys";
import { useGuardian } from "@/lib/store/store";
import type { IntegrationStatus, Preferences } from "@/lib/types";
import { downloadText } from "@/lib/utils";
import { BotMessageSquare, Building2, Database, Download, Landmark, PlugZap, RotateCcw, Settings, ShieldCheck, Trash2, Zap } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const STATUS: Record<IntegrationStatus, { label: string; tone: BadgeTone }> = {
  connected: { label: "Connected", tone: "teal" },
  not_configured: { label: "Not configured", tone: "neutral" },
  simulation: { label: "Simulation mode", tone: "orange" },
  error: { label: "Error", tone: "red" },
};

export default function SettingsPage() {
  const { state, business, mode, saveBusiness, updatePreferences, resetDemo, signOut } = useGuardian();
  const { data, error } = useIntegrations();
  const { confirm, node } = useConfirm();
  const [testing, setTesting] = useState(false);
  const [grokTest, setGrokTest] = useState<{ ok: boolean; detail: string; models?: string[] } | null>(null);
  const prefs = state.preferences;

  const togglePref = (k: keyof Preferences) => (v: boolean) => updatePreferences({ [k]: v });

  const testGrok = async () => {
    setTesting(true);
    try {
      const r = await postJson<{ ok: boolean; detail: string; models?: string[] }>("/api/integrations/test", { service: "grok" });
      setGrokTest(r);
    } catch (e) {
      setGrokTest({ ok: false, detail: e instanceof Error ? e.message : "Test failed" });
    } finally {
      setTesting(false);
    }
  };

  const grokStatus: IntegrationStatus = grokTest && !grokTest.ok && data?.grok.status === "connected" ? "error" : data?.grok.status ?? "not_configured";
  const integrations = [
    { key: "grok", name: "Grok · xAI API", icon: BotMessageSquare, status: grokStatus, desc: data?.grok.status === "connected" ? `Guardian AI uses ${data.grok.model}.` : "Set XAI_API_KEY (and optionally XAI_MODEL). Until then Guardian AI uses its built-in rules engine." },
    { key: "supabase", name: "Supabase", icon: Database, status: data?.supabase.status ?? "not_configured", desc: data?.supabase.status === "connected" ? "Accounts and data are stored in Supabase with row-level security." : "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY for accounts and cloud storage. Demo data stays in this browser." },
    { key: "simcloud", name: "SIMcloud Electricity API", icon: Zap, status: data?.simcloud.status ?? "simulation", desc: data?.simcloud.status === "connected" ? "Live meter validation and purchases." : "Set SIMCLOUD_API_KEY and SIMCLOUD_BASE_URL. Until then, validation and purchases are simulated." },
    { key: "municipal", name: "Municipal reporting", icon: Landmark, status: data?.municipal.status ?? "not_configured", desc: "No municipal submission API is connected. Complaints are prepared for you to lodge yourself. Planned for a future release." },
  ];

  const exportData = () => {
    downloadText(`sme-utility-guardian-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state, null, 2), "application/json");
    toast.success("Data exported");
  };

  const deleteLocal = async () => {
    if (mode !== "local") return;
    if (await confirm("Delete all workspace data?", "This permanently deletes your business profile, bills, incidents and history from this browser. This cannot be undone.", "Delete everything")) {
      localStorage.removeItem(storageKey("local"));
      await signOut();
    }
  };

  return (
    <div>
      <PageHeader icon={Settings} title="Settings" description="Manage your business profile, reminders, integrations and data." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2"><Building2 className="h-4 w-4" /> Business profile</CardTitle>
                <CardDescription>{business.isDemo ? "Demo profile — changes are saved in this browser and reset with the demo." : "Used across bills, complaints and loss estimates."}</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <BusinessForm
                initial={business}
                submitLabel="Save profile"
                onSubmit={(v) => {
                  saveBusiness({ ...business, ...v });
                  toast.success("Profile saved");
                }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2"><PlugZap className="h-4 w-4" /> API integrations</CardTitle>
                <CardDescription>Credentials are configured as server environment variables and are never shown here.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {error && <p className="text-xs text-critical">Could not load integration status.</p>}
              {integrations.map((i) => (
                <div key={i.key} className="flex flex-col gap-3 rounded-xl border border-navy-100 p-3.5 sm:flex-row sm:items-start">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-brand-400"><i.icon className="h-5 w-5" /></span>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-navy-900">{i.name}</p>
                      {data ? <Badge tone={STATUS[i.status].tone} dot>{STATUS[i.status].label}</Badge> : <span className="h-4 w-20 animate-pulse rounded bg-navy-100" />}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{i.desc}</p>
                    {i.key === "grok" && grokTest && (
                      <p className={`mt-1.5 text-xs font-medium ${grokTest.ok ? "text-brand-700" : "text-red-600"}`}>
                        {grokTest.detail}
                        {grokTest.models?.length ? <span className="block font-normal text-slate-500">Models available: {grokTest.models.join(", ")}</span> : null}
                      </p>
                    )}
                  </div>
                  {i.key === "grok" && data?.grok.status === "connected" && (
                    <Button size="sm" variant="secondary" onClick={testGrok} loading={testing}>Test connection</Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Account</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Workspace</span>
                <Badge tone={mode === "demo" ? "orange" : mode === "supabase" ? "teal" : "neutral"}>{mode === "demo" ? "Demo mode" : mode === "supabase" ? "Supabase account" : "Local (this browser)"}</Badge>
              </div>
              <div className="flex justify-between gap-2"><span className="text-slate-500">Owner</span><span className="truncate font-medium">{business.ownerName}</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-500">Email</span><span className="truncate font-medium">{business.email}</span></div>
              <Button variant="secondary" className="w-full" onClick={signOut}>{mode === "demo" ? "Exit demo" : "Sign out"}</Button>
            </CardContent>
          </Card>

          {mode === "demo" && (
            <Card className="border-amber-200 bg-amber-50/50">
              <CardHeader>
                <div>
                  <CardTitle>Demo mode is on</CardTitle>
                  <CardDescription>Khanyisa Corner Store is a fictional business. All changes stay in this browser.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <Button variant="warning" className="w-full" onClick={async () => { if (await confirm("Reset demo data?", "All demo changes will be replaced with the original data.", "Reset")) resetDemo(); }}>
                  <RotateCcw className="h-4 w-4" /> Reset demo data
                </Button>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle>Notification preferences</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {([
                ["billReminders", "Bill reminders", "Upcoming and overdue utility bills"],
                ["incidentAlerts", "Incident alerts", "Unresolved and high-priority incidents"],
                ["purchaseAlerts", "Purchase alerts", "Failed electricity purchases"],
                ["aiRecommendations", "AI recommendations", "New resilience and loss insights"],
              ] as const).map(([k, label, desc]) => (
                <div key={k} className="flex items-center justify-between gap-3">
                  <label htmlFor={`p-${k}`} className="text-sm"><span className="font-medium text-navy-900">{label}</span><span className="block text-[11px] text-slate-500">{desc}</span></label>
                  <Switch id={`p-${k}`} label={label} checked={prefs[k]} onChange={togglePref(k)} />
                </div>
              ))}
              <Field label="Remind me before a bill is due" htmlFor="p-days">
                <Select id="p-days" value={prefs.reminderDaysBefore} onChange={(e) => updatePreferences({ reminderDaysBefore: Number(e.target.value) })} disabled={!prefs.billReminders}>
                  {[1, 3, 5, 7, 10, 14].map((d) => <option key={d} value={d}>{d} day{d > 1 ? "s" : ""} before</option>)}
                </Select>
              </Field>
              <p className="text-[11px] text-slate-500">Reminders are shown in the app. SMS and email delivery are not yet available.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-brand-600" /> Privacy & data (POPIA)</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-slate-600">Your contact details are never shared with the AI model. Photos are stripped of location metadata before saving.</p>
              <Button variant="secondary" className="w-full" onClick={exportData}><Download className="h-4 w-4" /> Export my data (JSON)</Button>
              {mode === "local" && <Button variant="danger" className="w-full" onClick={deleteLocal}><Trash2 className="h-4 w-4" /> Delete all my data</Button>}
              {mode === "supabase" && <p className="text-[11px] text-slate-500">To delete your Supabase account and all data, contact the workspace administrator.</p>}
            </CardContent>
          </Card>
        </div>
      </div>
      {node}
    </div>
  );
}
