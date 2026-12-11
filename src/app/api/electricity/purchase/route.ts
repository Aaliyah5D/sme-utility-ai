import { NextResponse } from "next/server";
import { z } from "zod";
import { submitPurchase } from "@/lib/integrations/simcloud";
import { readJson } from "@/lib/server/http";

export const runtime = "nodejs";

const schema = z.object({
  meterNumber: z.string().trim().min(1).max(40),
  amount: z.number().min(20).max(5000),
  transactionId: z.string().min(8).max(80),
  // Explicit owner confirmation is mandatory for every purchase.
  confirmed: z.literal(true),
});

export async function POST(req: Request) {
  const parsed = await readJson(req, schema, "purchase", 10);
  if ("error" in parsed) return parsed.error;
  const { meterNumber, amount, transactionId } = parsed.data;
  try {
    const result = await submitPurchase({ meterNumber, amount, idempotencyKey: transactionId });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { mode: "live", status: "failed", failureReason: "Electricity provider unreachable", message: "The purchase could not be submitted. No money was taken by this app." },
      { status: 502 },
    );
  }
}
