import { NextResponse } from "next/server";
import { z } from "zod";
import { grokPing } from "@/lib/integrations/grok";
import { readJson } from "@/lib/server/http";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const parsed = await readJson(req, z.object({ service: z.literal("grok") }), "integration-test", 5);
  if ("error" in parsed) return parsed.error;
  const r = await grokPing();
  return NextResponse.json({ ok: r.ok, detail: r.detail, models: r.models });
}
