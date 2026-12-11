"use client";

import { Logo, LogoMark } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { enterDemo } from "@/lib/client/enter";
import {
  ArrowRight,
  BellRing,
  BotMessageSquare,
  Calculator,
  CheckCircle2,
  FileText,
  Lightbulb,
  PlayCircle,
  Receipt,
  ShieldCheck,
  Siren,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const FEATURES = [
  { icon: BotMessageSquare, title: "Guardian AI agent", text: "Ask in plain language. Grok checks your records, validates meters, calculates losses and prepares actions for your approval." },
  { icon: Zap, title: "Prepaid electricity", text: "Save and validate meters, prepare purchases and track every transaction — with explicit confirmation every time." },
  { icon: Receipt, title: "Utility bill tracking", text: "Water, electricity, refuse and rates in one place, with overdue detection and reminders before due dates." },
  { icon: Siren, title: "Incident reporting", text: "Record outages, water cuts, potholes and sewer problems with photos — and get a professional complaint ready to lodge." },
  { icon: Calculator, title: "Business impact", text: "A transparent calculator turns hours lost, spoiled stock and extra costs into a clear estimate of what a disruption cost." },
  { icon: Lightbulb, title: "Grounded recommendations", text: "Prioritised advice computed from your own records — never invented trends or statistics." },
];

const CHAT = [
  { me: true, text: "My fridge stopped working during the outage and I lost R1 200 of stock." },
  { me: false, text: "That's painful — let's put a number on it. Using your average of R420/hour for 9.5 hours plus R1 200 stock, your **estimated impact is R5 190**. Shall I save this against yesterday's outage?" },
];

export default function Landing() {
  const router = useRouter();
  const demo = () => router.push(enterDemo());

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-20 border-b border-white/5 bg-navy-900/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-2">
            <Link href="/sign-in" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-navy-200 hover:text-white sm:block">Sign in</Link>
            <Button size="sm" onClick={demo}><PlayCircle className="h-4 w-4" /> Try the demo</Button>
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden bg-navy-900 pb-20 pt-14 text-white sm:pt-20">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[32rem] w-[32rem] rounded-full bg-brand-500/20 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -left-20 bottom-0 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-xs font-semibold text-brand-300 ring-1 ring-white/10">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-400" /> AI operations assistant · powered by Grok
            </span>
            <h1 className="mt-5 text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
              Your business.<br />Your utilities.<br /><span className="text-brand-400">Your peace of mind.</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-navy-200">
              SME Utility Guardian helps South African small businesses manage electricity and water, report service-delivery problems and understand what every outage really costs — so owners can get back to serving customers.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" onClick={demo}><PlayCircle className="h-5 w-5" /> Enter demo mode</Button>
              <Button size="lg" variant="secondary" asChild><Link href="/register">Create account <ArrowRight className="h-4 w-4" /></Link></Button>
            </div>
            <p className="mt-4 text-xs text-navy-400">Demo uses a fictional spaza shop · no sign-up · electricity purchases are simulated</p>
          </div>

          <div className="relative animate-fade-up [animation-delay:120ms]">
            <div className="rounded-3xl bg-white p-5 text-navy-900 shadow-2xl ring-1 ring-white/10">
              <div className="flex items-center gap-3 border-b border-navy-50 pb-3">
                <LogoMark className="h-9 w-9" />
                <div>
                  <p className="text-sm font-bold">Guardian AI</p>
                  <p className="text-[11px] text-slate-500">Khanyisa Corner Store · Soweto</p>
                </div>
              </div>
              <div className="space-y-3 py-4">
                {CHAT.map((m, i) => (
                  <div key={i} className={m.me ? "flex justify-end" : "flex"}>
                    <p
                      className={m.me ? "max-w-[85%] rounded-2xl rounded-br-md bg-navy-900 px-3.5 py-2 text-sm text-white" : "max-w-[90%] rounded-2xl rounded-tl-md border border-navy-100 px-3.5 py-2 text-sm"}
                      dangerouslySetInnerHTML={{ __html: m.text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>") }}
                    />
                  </div>
                ))}
                <div className="rounded-xl border border-brand-300 p-3">
                  <p className="text-sm font-semibold">Save estimated impact of R5 190,00</p>
                  <p className="text-[11px] text-slate-500">Electricity outage · 9.5 h · estimate, not verified</p>
                  <div className="mt-2 flex justify-end gap-2">
                    <span className="rounded-lg border border-navy-100 px-2.5 py-1 text-xs font-semibold">Cancel</span>
                    <span className="rounded-lg bg-brand-500 px-2.5 py-1 text-xs font-semibold text-white">Save estimate</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-5 -left-4 hidden rounded-2xl bg-white p-3 text-navy-900 shadow-lift sm:flex sm:items-center sm:gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-100 text-red-600"><BellRing className="h-4 w-4" /></span>
              <div><p className="text-xs font-bold">Electricity bill overdue</p><p className="text-[11px] text-slate-500">R2 612,40 · 5 days overdue</p></div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-700">The problem</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight">Small businesses carry the cost of every outage — and the admin that follows.</h2>
          <p className="mt-4 text-slate-600">
            When the power or water goes off, a spaza shop loses cold stock and card sales; a salon sends clients home; a workshop stands idle. Afterwards the owner must chase bills, buy electricity, phone the municipality and keep track of complaint numbers — usually on a phone, between customers.
          </p>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-navy-100 bg-white p-6 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-brand-400"><f.icon className="h-5 w-5" /></span>
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white py-20">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-700">Not just a chatbot</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">An agent that acts — with you in control</h2>
            <p className="mt-4 text-slate-600">Guardian AI follows a clear workflow: understand the request, retrieve your records, validate, choose a tool, execute, explain — and always ask before anything financial or external happens.</p>
            <ul className="mt-6 space-y-3 text-sm">
              {[
                "Never invents municipal information, reference numbers or transaction confirmations",
                "Never pays or submits anything without your explicit approval",
                "Loss figures come from a deterministic engine and are always labelled estimates",
                "Contact details stay private — POPIA-conscious by design",
              ].map((t) => (
                <li key={t} className="flex gap-2.5"><ShieldCheck className="h-5 w-5 shrink-0 text-brand-600" /> {t}</li>
              ))}
            </ul>
          </div>
          <ol className="space-y-3">
            {[
              ["Understand", "“I've run out of electricity”"],
              ["Retrieve & validate", "Reads your meters, validates DEMO-METER-001 via SIMcloud (or simulation)"],
              ["Prepare", "Creates a R500 purchase request — pending confirmation"],
              ["Confirm", "You review and approve; the result is recorded with its reference"],
              ["Follow up", "Spots unresolved complaints and drafts follow-ups"],
            ].map(([h, t], i) => (
              <li key={h} className="flex gap-4 rounded-2xl border border-navy-100 p-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-500 text-sm font-bold text-white">{i + 1}</span>
                <div><p className="font-semibold">{h}</p><p className="text-sm text-slate-600">{t}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-navy-900 px-6 py-12 text-center text-white sm:px-12">
          <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-64 w-[40rem] rounded-full bg-brand-500/20 blur-3xl" aria-hidden />
          <h2 className="relative text-3xl font-bold tracking-tight">See it work in two minutes</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-navy-200">Ask Guardian a question, report a pothole with a photo, calculate outage losses and prepare a municipal complaint — all with demo data.</p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <Button size="lg" onClick={demo}><PlayCircle className="h-5 w-5" /> Enter demo mode</Button>
          </div>
          <div className="relative mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-navy-300">
            {["Dashboard", "Guardian AI", "Incident reports", "Loss calculator", "Complaint drafts"].map((t) => (
              <span key={t} className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-brand-400" />{t}</span>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-navy-100 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <Logo dark={false} />
          <p className="flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" /> Hackathon prototype. Demo data is fictional. Not affiliated with any municipality or utility.</p>
        </div>
      </footer>
    </div>
  );
}
