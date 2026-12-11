"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/dialog";
import { Markdown } from "@/components/ui/markdown";
import { LogoMark } from "@/components/layout/logo";
import { buildSnapshot } from "@/lib/ai/snapshot";
import { applyProposal, postJson } from "@/lib/client/actions";
import { computeStats } from "@/lib/engine/derive";
import { UTILITY_TYPE_LABEL } from "@/lib/labels";
import { useGuardian } from "@/lib/store/store";
import type { ChatMessage, Proposal, ToolTraceEntry } from "@/lib/types";
import { cn, dueLabel, formatZAR, newId, nowIso } from "@/lib/utils";
import {
  ArrowUp,
  BotMessageSquare,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Receipt,
  Siren,
  Trash2,
  Wrench,
  XCircle,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

const SUGGESTED = [
  "I have run out of electricity. Help me buy more.",
  "My water has been disconnected. What should I do?",
  "Calculate how much money I lost during yesterday's power outage.",
  "Remind me when my electricity bill is due.",
  "Help me report a pothole outside my business.",
  "Which of my utility bills are overdue?",
  "My fridge stopped working during loadshedding and I lost R1200 of stock.",
  "Show me all unresolved municipal complaints.",
];

interface GuardianResponse {
  reply: string;
  proposals: Proposal[];
  toolTrace: ToolTraceEntry[];
  suggestions?: string[];
  mode: "grok" | "simulation";
  model?: string;
  grokError?: string;
}

const PROPOSAL_ICON = { electricity_purchase: Zap, incident_report: Siren, utility_bill: Receipt, impact_record: Calculator } as const;
const CONFIRM_LABEL = { electricity_purchase: "Confirm purchase", incident_report: "Save as draft incident", utility_bill: "Save bill", impact_record: "Save estimate" } as const;

function ProposalCard({ p, onConfirm, onDismiss, busy }: { p: Proposal; onConfirm: () => void; onDismiss: () => void; busy: boolean }) {
  const Icon = PROPOSAL_ICON[p.kind];
  const resultHref = p.resultId
    ? p.kind === "incident_report" ? `/incidents/${p.resultId}` : p.kind === "electricity_purchase" ? "/electricity" : p.kind === "utility_bill" ? "/bills" : "/impact"
    : null;
  const isSim = p.kind === "electricity_purchase" && p.payload.mode !== "live";
  return (
    <div className={cn("mt-3 overflow-hidden rounded-xl border bg-white", p.state === "awaiting_confirmation" ? "border-brand-300 shadow-card" : "border-navy-100")}>
      <div className="flex items-start gap-3 px-3.5 py-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-brand-400"><Icon className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-sm font-semibold text-navy-900">{p.title}</p>
            {isSim && <Badge tone="orange">Simulation</Badge>}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{p.summary}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-navy-50 bg-navy-50/50 px-3.5 py-2.5">
        {p.state === "awaiting_confirmation" ? (
          <>
            <span className="mr-auto text-[11px] font-semibold text-amber-700">Awaiting your confirmation — nothing has happened yet</span>
            <Button size="sm" variant="secondary" onClick={onDismiss} disabled={busy}>Cancel</Button>
            <Button size="sm" onClick={onConfirm} loading={busy}>{CONFIRM_LABEL[p.kind]}</Button>
          </>
        ) : p.state === "confirmed" ? (
          <span className="flex w-full items-center gap-1.5 text-xs font-semibold text-brand-700">
            <CheckCircle2 className="h-4 w-4" /> Confirmed by you
            {resultHref && <Link href={resultHref} className="ml-auto underline underline-offset-2">View record</Link>}
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><XCircle className="h-4 w-4" /> Cancelled</span>
        )}
      </div>
    </div>
  );
}

function Trace({ trace }: { trace: ToolTraceEntry[] }) {
  const [open, setOpen] = useState(false);
  if (!trace.length) return null;
  return (
    <div className="mt-2">
      <button onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-navy-800" aria-expanded={open}>
        <Wrench className="h-3 w-3" /> {trace.length} step{trace.length > 1 ? "s" : ""} taken
        <ChevronDown className={cn("h-3 w-3 transition", open && "rotate-180")} />
      </button>
      {open && (
        <ol className="mt-1.5 space-y-1 border-l-2 border-brand-200 pl-3">
          {trace.map((t, i) => (
            <li key={i} className="text-[11px] text-slate-600"><code className="font-mono text-[10px] text-brand-700">{t.tool}</code> — {t.summary}</li>
          ))}
        </ol>
      )}
    </div>
  );
}

function GuardianInner() {
  const store = useGuardian();
  const { state, business, addMessage, updateMessage, clearConversation } = store;
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [busyProposal, setBusyProposal] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { confirm, node } = useConfirm();
  const params = useSearchParams();
  const sentInitial = useRef(false);

  const messages = useMemo(() => [...state.messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [state.messages]);
  const stats = useMemo(() => computeStats(state), [state]);
  const lastMode = [...messages].reverse().find((m) => m.role === "assistant")?.mode;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sending]);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || sending) return;
    setInput("");
    setSuggestions([]);
    const userMsg: ChatMessage = { id: newId(), role: "user", content: content.slice(0, 4000), createdAt: nowIso() };
    addMessage(userMsg);
    setSending(true);
    const history = [...messages, userMsg].slice(-16).map((m) => ({ role: m.role, content: m.content.slice(0, 5000) }));
    try {
      const r = await postJson<GuardianResponse>("/api/guardian", { messages: history, snapshot: buildSnapshot(state) });
      addMessage({
        id: newId(),
        role: "assistant",
        content: r.reply + (r.grokError ? `\n\n_Grok was unavailable (${r.grokError}), so Guardian's built-in rules engine answered._` : ""),
        createdAt: nowIso(),
        mode: r.mode,
        model: r.model,
        proposals: r.proposals,
        toolTrace: r.toolTrace,
      });
      setSuggestions(r.suggestions ?? []);
    } catch (e) {
      addMessage({ id: newId(), role: "assistant", content: `Sorry — I couldn't process that. ${e instanceof Error ? e.message : ""}`, createdAt: nowIso(), error: true });
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  useEffect(() => {
    const q = params.get("q");
    if (q && !sentInitial.current) {
      sentInitial.current = true;
      void send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const resolveProposal = async (msg: ChatMessage, p: Proposal, accept: boolean) => {
    const set = (patch: Partial<Proposal>) => {
      const latest = store.state.messages.find((m) => m.id === msg.id) ?? msg;
      updateMessage(msg.id, { proposals: (latest.proposals ?? []).map((x) => (x.id === p.id ? { ...x, ...patch } : x)) });
    };
    if (!accept) return set({ state: "dismissed" });
    setBusyProposal(p.id);
    try {
      const resultId = await applyProposal(store, p);
      set({ state: "confirmed", resultId });
    } finally {
      setBusyProposal(null);
    }
  };

  const onClear = async () => {
    if (await confirm("Clear conversation?", "This deletes the Guardian AI conversation history. Your bills, incidents and transactions are not affected.", "Clear")) clearConversation();
  };

  const overdue = state.bills.filter((b) => b.status !== "paid").sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 3);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
      <Card className="flex h-[calc(100vh-11rem)] min-h-[520px] flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-navy-50 px-4 py-3 sm:px-5">
          <LogoMark className="h-10 w-10" />
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-bold text-navy-900">Guardian AI</h1>
            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" aria-hidden /> Operations assistant for {business.name}
            </p>
          </div>
          {lastMode && (
            <Badge tone={lastMode === "grok" ? "teal" : "orange"} className="hidden sm:inline-flex">
              <Cpu className="h-3 w-3" /> {lastMode === "grok" ? "Powered by Grok" : "Simulation · rules engine"}
            </Badge>
          )}
          <Button variant="ghost" size="sm" onClick={onClear} disabled={!messages.length} aria-label="Clear conversation">
            <Trash2 className="h-4 w-4" /> <span className="hidden sm:inline">Clear</span>
          </Button>
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-5 overflow-y-auto bg-canvas/60 px-4 py-5 sm:px-6" aria-live="polite">
          {!messages.length && (
            <div className="mx-auto max-w-2xl py-6 text-center animate-fade-up">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-900 text-brand-400 shadow-lift">
                <BotMessageSquare className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-xl font-bold text-navy-900">How can I protect your business today?</h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                I can check your bills, prepare electricity purchases, record incidents, estimate losses and draft municipal complaints. I always ask before doing anything that costs money.
              </p>
              <div className="mt-6 grid gap-2 text-left sm:grid-cols-2">
                {SUGGESTED.map((s) => (
                  <button key={s} onClick={() => send(s)} className="rounded-xl border border-navy-100 bg-white px-3.5 py-2.5 text-[13px] text-navy-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end animate-fade-up">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-navy-900 px-4 py-2.5 text-sm text-white shadow-sm">{m.content}</div>
              </div>
            ) : (
              <div key={m.id} className="flex gap-3 animate-fade-up">
                <LogoMark className="mt-0.5 h-8 w-8 shrink-0" />
                <div className="min-w-0 max-w-[90%] flex-1 sm:max-w-[85%]">
                  <div className={cn("rounded-2xl rounded-tl-md border bg-white px-4 py-3 shadow-sm", m.error ? "border-red-200" : "border-navy-100")}>
                    <Markdown>{m.content}</Markdown>
                    {m.proposals?.map((p) => (
                      <ProposalCard key={p.id} p={p} busy={busyProposal === p.id} onConfirm={() => resolveProposal(m, p, true)} onDismiss={() => resolveProposal(m, p, false)} />
                    ))}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 px-1">
                    {m.mode && (
                      <span className={cn("text-[10px] font-semibold uppercase tracking-wide", m.mode === "grok" ? "text-brand-700" : "text-amber-700")}>
                        {m.mode === "grok" ? `Grok${m.model ? ` · ${m.model}` : ""}` : "Simulation mode — Grok not configured"}
                      </span>
                    )}
                    {m.toolTrace && <Trace trace={m.toolTrace} />}
                  </div>
                </div>
              </div>
            ),
          )}

          {sending && (
            <div className="flex gap-3" role="status" aria-label="Guardian AI is thinking">
              <LogoMark className="h-8 w-8 shrink-0" />
              <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-md border border-navy-100 bg-white px-4 py-3.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-brand-500" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
                <span className="ml-2 text-xs text-slate-500">Checking your records…</span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <div className="border-t border-navy-50 bg-white px-4 py-3 sm:px-5">
          {(suggestions.length > 0 || (messages.length > 0 && !sending)) && (
            <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
              {(suggestions.length ? suggestions : SUGGESTED.slice(0, 4)).map((s) => (
                <button key={s} onClick={() => send(s)} className="shrink-0 rounded-full border border-navy-100 bg-white px-3 py-1 text-xs font-medium text-navy-700 hover:border-brand-300 hover:bg-brand-50">
                  {s}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
            className="flex items-end gap-2"
          >
            <label htmlFor="guardian-input" className="sr-only">Message Guardian AI</label>
            <textarea
              id="guardian-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              rows={1}
              maxLength={4000}
              placeholder="Ask about bills, outages, electricity, losses…"
              className="max-h-36 min-h-11 flex-1 resize-none rounded-xl border border-navy-100 bg-canvas px-4 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15"
            />
            <Button type="submit" size="icon" className="h-11 w-11 rounded-xl" disabled={!input.trim()} loading={sending} aria-label="Send message">
              {!sending && <ArrowUp className="h-5 w-5" />}
            </Button>
          </form>
          <p className="mt-1.5 text-[10px] text-slate-400">
            Guardian AI only uses your business records. Purchases and records need your confirmation. Contact details are never sent to the AI.
          </p>
        </div>
      </Card>

      {/* Context panel */}
      <aside className="space-y-4" aria-label="Business context">
        <Card>
          <CardHeader><CardTitle className="text-sm">What Guardian can see</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between"><span className="text-slate-500">Outstanding bills</span><span className="tabular font-semibold">{formatZAR(stats.outstandingTotal)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Open incidents</span><span className="font-semibold">{stats.activeIncidents.length}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Est. losses (30 days)</span><span className="tabular font-semibold">{formatZAR(stats.estimatedLosses30d)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Prepaid meter</span><span className="font-mono text-[11px] font-semibold">{business.electricityMeter ?? "—"}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Avg. hourly revenue</span><span className="tabular font-semibold">{formatZAR(business.hourlyRevenue)}</span></div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Bills needing attention</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {overdue.length ? overdue.map((b) => (
              <button key={b.id} onClick={() => send(`Tell me about my ${UTILITY_TYPE_LABEL[b.utilityType].toLowerCase()} bill of ${formatZAR(b.amount)} — is it overdue?`)} className="w-full rounded-lg border border-navy-50 px-3 py-2 text-left text-xs hover:bg-navy-50">
                <span className="font-semibold text-navy-900">{UTILITY_TYPE_LABEL[b.utilityType]}</span> · {formatZAR(b.amount)}
                <span className="block text-[11px] text-slate-500">{b.status === "pending_verification" ? "Pending verification" : dueLabel(b.dueDate)}</span>
              </button>
            )) : <p className="text-xs text-slate-500">No unpaid bills.</p>}
          </CardContent>
        </Card>
        <Card className="bg-navy-900 text-white">
          <CardContent className="space-y-2 text-xs text-navy-200">
            <p className="font-semibold text-white">Responsible AI</p>
            <p>Guardian never invents reference numbers or confirmations, never makes payments without your approval, and labels every loss figure as an estimate.</p>
          </CardContent>
        </Card>
      </aside>
      {node}
    </div>
  );
}

export default function GuardianPage() {
  return (
    <Suspense>
      <GuardianInner />
    </Suspense>
  );
}
