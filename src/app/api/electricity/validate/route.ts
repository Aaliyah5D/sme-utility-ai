import { NextResponse } from "next/server";
import { z } from "zod";
import { validateMeter } from "@/lib/integrations/simcloud";
import { readJson } from "@/lib/server/http";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const parsed = await readJson(req, z.object({ meterNumber: z.string().trim().min(1).max(40) }), "meter-validate", 30);
  if ("error" in parsed) return parsed.error;
  try {
    return NextResponse.json(await validateMeter(parsed.data.meterNumber));
  } catch {
    return NextResponse.json({ error: "Meter validation service unavailable" }, { status: 502 });
  }
}
