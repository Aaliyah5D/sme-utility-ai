import { NextResponse } from "next/server";
import { grokConfig, isGrokConfigured } from "@/lib/integrations/grok";
import { isSimcloudConfigured } from "@/lib/integrations/simcloud";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reports which integrations are configured. Never returns secret values. */
export async function GET() {
  return NextResponse.json({
    grok: { status: isGrokConfigured() ? "connected" : "simulation", model: isGrokConfigured() ? grokConfig().model : null },
    supabase: { status: isSupabaseConfigured ? "connected" : "not_configured" },
    simcloud: { status: isSimcloudConfigured() ? "connected" : "simulation" },
    municipal: { status: "not_configured" },
  });
}
