"use client";

import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { PhotoUpload } from "@/components/photo-upload";
import { createIncident } from "@/lib/client/actions";
import { AFFECTED_ACTIVITY_OPTIONS, INCIDENT_TYPE_LABEL, SEVERITY_LABEL } from "@/lib/labels";
import { useGuardian } from "@/lib/store/store";
import { INCIDENT_TYPES, SEVERITIES, type Incident } from "@/lib/types";
import { cn, toDateTimeInput } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

const schema = z.object({
  type: z.enum(INCIDENT_TYPES),
  title: z.string().trim().min(4, "Add a short title (at least 4 characters)").max(120),
  location: z.string().trim().min(3, "Where is the problem?").max(200),
  occurredAt: z
    .string()
    .min(1, "When did it start?")
    .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date")
    .refine((v) => Date.parse(v) <= Date.now() + 60 * 60 * 1000, "Date can't be in the future"),
  description: z.string().trim().min(10, "Describe what happened (at least 10 characters)").max(2000),
  severity: z.enum(SEVERITIES),
  durationHours: z.coerce.number().min(0, "Can't be negative").max(24 * 60, "That's longer than 60 days"),
});

export function IncidentForm({ onDone }: { onDone?: () => void }) {
  const store = useGuardian();
  const { business } = store;
  const router = useRouter();
  const [form, setForm] = useState({
    type: "electricity_outage" as Incident["type"],
    title: "",
    location: `${business.address}, ${business.city}`,
    occurredAt: toDateTimeInput(new Date()),
    description: "",
    severity: "medium" as Incident["severity"],
    durationHours: "0",
  });
  const [activities, setActivities] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | undefined>();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = (status: "draft" | "pending_submission") => {
    const p = schema.safeParse(form);
    if (!p.success) {
      setErrors(Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
      toast.error("Please fix the highlighted fields");
      return;
    }
    const inc = createIncident(store, { ...p.data, occurredAt: new Date(p.data.occurredAt).toISOString(), affectedActivities: activities, photoUrl: photo, status });
    toast.success(status === "draft" ? "Incident saved as draft" : "Incident saved — prepare your complaint next", { description: inc.title });
    onDone?.();
    router.push(`/incidents/${inc.id}${status === "pending_submission" ? "?prepare=1" : ""}`);
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); save("pending_submission"); }} className="grid gap-4 md:grid-cols-2" noValidate>
      <Field label="Incident type" htmlFor="i-type">
        <Select id="i-type" value={form.type} onChange={set("type")}>
          {INCIDENT_TYPES.map((t) => <option key={t} value={t}>{INCIDENT_TYPE_LABEL[t]}</option>)}
        </Select>
      </Field>
      <Field label="Severity" htmlFor="i-sev">
        <Select id="i-sev" value={form.severity} onChange={set("severity")}>
          {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_LABEL[s]}</option>)}
        </Select>
      </Field>
      <Field label="Title" htmlFor="i-title" error={errors.title} className="md:col-span-2">
        <Input id="i-title" value={form.title} onChange={set("title")} placeholder="e.g. Power outage since 10:00 — whole street" aria-invalid={!!errors.title} maxLength={120} />
      </Field>
      <Field label="Location" htmlFor="i-loc" error={errors.location} className="md:col-span-2">
        <Input id="i-loc" value={form.location} onChange={set("location")} aria-invalid={!!errors.location} />
      </Field>
      <Field label="Date and time it started" htmlFor="i-when" error={errors.occurredAt}>
        <Input id="i-when" type="datetime-local" value={form.occurredAt} onChange={set("occurredAt")} aria-invalid={!!errors.occurredAt} />
      </Field>
      <Field label="Duration of disruption (hours)" htmlFor="i-dur" error={errors.durationHours} hint="Use 0 if ongoing or not applicable">
        <Input id="i-dur" type="number" min={0} step="0.5" value={form.durationHours} onChange={set("durationHours")} aria-invalid={!!errors.durationHours} />
      </Field>
      <Field label="Description" htmlFor="i-desc" error={errors.description} className="md:col-span-2">
        <Textarea id="i-desc" value={form.description} onChange={set("description")} maxLength={2000} placeholder="What happened? What did you see? Did neighbours also lose service?" aria-invalid={!!errors.description} />
      </Field>
      <fieldset className="md:col-span-2">
        <legend className="mb-1.5 text-xs font-semibold text-navy-700">Business activities affected</legend>
        <div className="flex flex-wrap gap-2">
          {AFFECTED_ACTIVITY_OPTIONS.map((a) => {
            const on = activities.includes(a);
            return (
              <button
                type="button"
                key={a}
                aria-pressed={on}
                onClick={() => setActivities((xs) => (on ? xs.filter((x) => x !== a) : [...xs, a]))}
                className={cn("rounded-full border px-3 py-1 text-xs font-medium transition", on ? "border-brand-500 bg-brand-500 text-white" : "border-navy-100 bg-white text-navy-700 hover:border-brand-300")}
              >
                {a}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="md:col-span-2">
        <p className="mb-1.5 text-xs font-semibold text-navy-700">Photograph <span className="font-normal text-slate-400">(optional)</span></p>
        <PhotoUpload value={photo} onChange={setPhoto} sampleUrl="/demo/sample-pothole.jpg" />
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end md:col-span-2">
        <Button type="button" variant="secondary" onClick={() => save("draft")}>Save as draft</Button>
        <Button type="submit">Save & prepare complaint</Button>
      </div>
    </form>
  );
}
