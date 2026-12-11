import "server-only";
import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { clientKey, rateLimit } from "./rate-limit";

export const MAX_BODY_BYTES = 400_000;

export function jsonError(message: string, status = 400, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

/** Rate-limit, size-check and validate a JSON request body. */
export async function readJson<T>(req: Request, schema: ZodType<T>, scope: string, limit = 20) {
  const rl = rateLimit(clientKey(req, scope), limit);
  if (!rl.ok) return { error: jsonError(`Too many requests. Try again in ${rl.retryAfter}s.`, 429) } as const;
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return { error: jsonError("Request too large", 413) } as const;
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { error: jsonError("Invalid JSON") } as const;
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return { error: jsonError("Invalid request", 400, { issues: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`) }) } as const;
  }
  return { data: parsed.data } as const;
}
