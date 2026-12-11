import "server-only";
import { grokChat, type GrokMessage } from "../integrations/grok";
import type { AppState, Proposal, ToolTraceEntry } from "../types";
import { formatDate } from "../utils";
import { GUARDIAN_SYSTEM_PROMPT } from "./system-prompt";
import { GUARDIAN_TOOLS, runTool } from "./tools";

const MAX_STEPS = 6;

export interface GrokAgentResult {
  reply: string;
  proposals: Proposal[];
  toolTrace: ToolTraceEntry[];
  model: string;
}

/**
 * Agent loop: Grok decides which tools to call; read tools run server-side
 * against the business snapshot; propose_* tools create confirmation cards.
 */
export async function runGrokAgent(history: { role: "user" | "assistant"; content: string }[], state: AppState): Promise<GrokAgentResult> {
  const b = state.business!;
  const messages: GrokMessage[] = [
    { role: "system", content: GUARDIAN_SYSTEM_PROMPT },
    {
      role: "system",
      content: `Context: today is ${formatDate(new Date().toISOString())} (${new Date().toISOString().slice(0, 10)}). You are assisting ${b.name}, a ${b.category} in ${b.city}, ${b.province}. ${b.isDemo ? "This is DEMO MODE with fictional data — mention it if the owner asks whether data is real." : ""} Integrations available to tools: electricity vending ${process.env.SIMCLOUD_API_KEY ? "LIVE (SIMcloud)" : "SIMULATION"}; municipal submission: NOT AVAILABLE (prepared complaints only); bill payments: NOT AVAILABLE.`,
    },
    ...history.map((m) => ({ role: m.role, content: m.content }) as GrokMessage),
  ];
  const proposals: Proposal[] = [];
  const toolTrace: ToolTraceEntry[] = [];
  let model = "";

  for (let step = 0; step < MAX_STEPS; step++) {
    const { message, model: m } = await grokChat({ messages, tools: GUARDIAN_TOOLS, temperature: 0.3 });
    model = m;
    const calls = message.tool_calls ?? [];
    if (!calls.length) {
      return { reply: (message.content ?? "").trim() || "I wasn't able to produce an answer — please try rephrasing.", proposals, toolTrace, model };
    }
    messages.push({ role: "assistant", content: message.content ?? null, tool_calls: calls });
    for (const c of calls.slice(0, 6)) {
      let args: unknown = {};
      try {
        args = JSON.parse(c.function.arguments || "{}");
      } catch {
        args = {};
      }
      const out = await runTool(c.function.name, args, state);
      toolTrace.push({ tool: c.function.name, summary: out.summary });
      if (out.proposal) proposals.push(out.proposal);
      messages.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(out.result).slice(0, 12_000) });
    }
  }
  return {
    reply: "I gathered the information but ran out of steps before finishing. Here's what I did — please ask me to continue.",
    proposals,
    toolTrace,
    model,
  };
}
