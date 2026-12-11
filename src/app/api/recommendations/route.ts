import { NextResponse } from "next/server";
import { z } from "zod";
import { snapshotSchema, snapshotToState } from "@/lib/ai/snapshot";
import { computeStats } from "@/lib/engine/derive";
import { buildRecommendations } from "@/lib/engine/recommendations";
import { grokChat, isGrokConfigured } from "@/lib/integrations/grok";
import { readJson } from "@/lib/server/http";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const parsed = await readJson(req, z.object({ snapshot: snapshotSchema }), "recommendations", 10);
  if ("error" in parsed) return parsed.error;
  if (!isGrokConfigured()) {
    return NextResponse.json({ error: "Grok is not configured — showing rules-based recommendations only." }, { status: 503 });
  }
  const state = snapshotToState(parsed.data.snapshot);
  const recs = buildRecommendations(state);
  const s = computeStats(state);
  const facts = {
    business: { name: state.business!.name, category: state.business!.category, city: state.business!.city },
    stats: {
      outstandingBillsZAR: s.outstandingTotal,
      overdueBills: s.overdueCount,
      activeIncidents: s.activeIncidents.length,
      unresolvedComplaints: s.unresolvedComplaints.length,
      estimatedLossesLast30DaysZAR: s.estimatedLosses30d,
      estimatedLossesAllTimeZAR: s.estimatedLossesTotal,
    },
    computedRecommendations: recs.map(({ priority, title, detail, basis }) => ({ priority, title, detail, basis })),
  };
  try {
    const { message, model } = await grokChat({
      temperature: 0.3,
      maxTokens: 900,
      messages: [
        {
          role: "system",
          content:
            "You are Guardian AI, an operations advisor for a South African small business. Write a short weekly briefing in Markdown: a 2-sentence overview, then 'This week, do this:' with at most 5 numbered actions ordered by urgency, then one practical resilience tip relevant to the business category. Use ONLY the facts provided — do not invent numbers, trends, dates or municipal information. Loss figures are estimates; say so. Under 220 words.",
        },
        { role: "user", content: JSON.stringify(facts) },
      ],
    });
    return NextResponse.json({ content: (message.content ?? "").trim(), model });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Grok failed" }, { status: 502 });
  }
}
