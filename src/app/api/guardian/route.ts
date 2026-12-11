import { NextResponse } from "next/server";
import { z } from "zod";
import { runGrokAgent } from "@/lib/ai/agent";
import { fallbackAgent } from "@/lib/ai/fallback-agent";
import { snapshotSchema, snapshotToState } from "@/lib/ai/snapshot";
import { GrokError, isGrokConfigured } from "@/lib/integrations/grok";
import { readJson } from "@/lib/server/http";

export const runtime = "nodejs";
export const maxDuration = 60;

const bodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(6000) }))
    .min(1)
    .max(30),
  snapshot: snapshotSchema,
});

export async function POST(req: Request) {
  const parsed = await readJson(req, bodySchema, "guardian", 20);
  if ("error" in parsed) return parsed.error;
  const { messages, snapshot } = parsed.data;
  const last = messages[messages.length - 1];
  if (last.role !== "user" || !last.content.trim()) {
    return NextResponse.json({ error: "The last message must be from the user" }, { status: 400 });
  }
  const state = snapshotToState(snapshot);
  const history = messages.slice(-16);

  if (isGrokConfigured()) {
    try {
      const r = await runGrokAgent(history, state);
      return NextResponse.json({ ...r, mode: "grok", suggestions: [] });
    } catch (e) {
      // Fall back to the rules engine, but tell the user Grok failed.
      const r = await fallbackAgent(last.content, state, history);
      const reason = e instanceof GrokError ? e.message : "Grok request failed";
      return NextResponse.json({ ...r, mode: "simulation", grokError: reason });
    }
  }
  const r = await fallbackAgent(last.content, state, history);
  return NextResponse.json({ ...r, mode: "simulation" });
}
