import "server-only";

/**
 * Grok (xAI) client. xAI exposes an OpenAI-compatible Chat Completions API
 * with function calling at {XAI_BASE_URL}/chat/completions.
 * The key is read server-side only and never sent to the browser.
 */
export const grokConfig = () => ({
  apiKey: process.env.XAI_API_KEY ?? "",
  model: process.env.XAI_MODEL || "grok-4",
  baseUrl: (process.env.XAI_BASE_URL || "https://api.x.ai/v1").replace(/\/$/, ""),
});

export const isGrokConfigured = () => Boolean(grokConfig().apiKey);

export interface GrokToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type GrokMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: GrokToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface GrokTool {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export class GrokError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

export async function grokChat(opts: {
  messages: GrokMessage[];
  tools?: GrokTool[];
  temperature?: number;
  maxTokens?: number;
  responseFormatJson?: boolean;
  timeoutMs?: number;
}): Promise<{ message: Extract<GrokMessage, { role: "assistant" }>; model: string }> {
  const cfg = grokConfig();
  if (!cfg.apiKey) throw new GrokError("Grok is not configured", 503);
  const body: Record<string, unknown> = {
    model: cfg.model,
    messages: opts.messages,
    temperature: opts.temperature ?? 0.3,
    max_tokens: opts.maxTokens ?? 1400,
  };
  if (opts.tools?.length) {
    body.tools = opts.tools;
    body.tool_choice = "auto";
  }
  if (opts.responseFormatJson) body.response_format = { type: "json_object" };

  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
      cache: "no-store",
    });
  } catch (e) {
    throw new GrokError(e instanceof Error && e.name === "TimeoutError" ? "Grok request timed out" : "Could not reach the Grok API");
  }
  if (!res.ok) {
    // Never forward raw provider bodies (they can echo request details).
    const hint = res.status === 401 || res.status === 403 ? "check XAI_API_KEY" : res.status === 404 ? "check XAI_MODEL" : res.status === 429 ? "rate limited" : "provider error";
    throw new GrokError(`Grok API returned ${res.status} (${hint})`, res.status);
  }
  const json = (await res.json()) as { model?: string; choices?: { message?: Extract<GrokMessage, { role: "assistant" }> }[] };
  const message = json.choices?.[0]?.message;
  if (!message) throw new GrokError("Grok returned an empty response");
  return { message, model: json.model ?? cfg.model };
}

/** Lightweight connectivity check: lists models visible to the key. */
export async function grokPing(): Promise<{ ok: boolean; detail: string; models?: string[] }> {
  const cfg = grokConfig();
  if (!cfg.apiKey) return { ok: false, detail: "XAI_API_KEY not set" };
  try {
    const res = await fetch(`${cfg.baseUrl}/models`, {
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, detail: `xAI returned ${res.status}` };
    const json = (await res.json()) as { data?: { id: string }[] };
    const models = (json.data ?? []).map((m) => m.id);
    const hasModel = models.length === 0 || models.includes(cfg.model);
    return {
      ok: hasModel,
      detail: hasModel ? `Connected — using ${cfg.model}` : `Key works, but model "${cfg.model}" is not in your model list`,
      models: models.slice(0, 30),
    };
  } catch {
    return { ok: false, detail: "Could not reach api.x.ai" };
  }
}
