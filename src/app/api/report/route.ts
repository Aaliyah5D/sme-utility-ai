import { NextResponse } from "next/server";
import { z } from "zod";
import { grokChat, isGrokConfigured } from "@/lib/integrations/grok";
import { INCIDENT_TYPE_LABEL } from "@/lib/labels";
import { PREPARED_BANNER, complaintTemplate, type ReportBusiness, type ReportIncident } from "@/lib/report/templates";
import { readJson } from "@/lib/server/http";
import type { ImpactRecord } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const rec = z.record(z.string(), z.unknown());
const bodySchema = z.object({
  incident: rec,
  business: rec,
  impacts: z.array(rec).max(20),
  kind: z.enum(["complaint", "follow_up"]).default("complaint"),
});

export async function POST(req: Request) {
  const parsed = await readJson(req, bodySchema, "report", 15);
  if ("error" in parsed) return parsed.error;
  const incident = parsed.data.incident as unknown as ReportIncident;
  const business = parsed.data.business as unknown as ReportBusiness;
  const impacts = parsed.data.impacts as unknown as ImpactRecord[];
  if (!incident?.type || !business?.name) return NextResponse.json({ error: "Missing incident or business" }, { status: 400 });

  const template = complaintTemplate(incident, business, impacts);
  if (!isGrokConfigured()) {
    return NextResponse.json({ content: template, generatedBy: "template" });
  }

  const task =
    parsed.data.kind === "follow_up"
      ? "Write a short, firm but polite FOLLOW-UP message (email/WhatsApp) about this already-reported complaint, asking for status and a resolution date."
      : "Write a professional, structured municipal service-delivery complaint report in Markdown with these sections: Complainant, Incident details, Description, Impact on the business, Request.";
  try {
    const { message, model } = await grokChat({
      temperature: 0.2,
      maxTokens: 1200,
      messages: [
        {
          role: "system",
          content: `You prepare municipal complaint documents for South African small businesses. ${task}
Rules: use ONLY the facts in the JSON below. Never invent reference numbers, officials' names, phone numbers, legislation section numbers, dates or amounts. If the municipal reference is missing write "None yet — to be issued on submission". Describe any loss amounts as ESTIMATED and not independently verified. Start the document with this exact blockquote line: "> ${PREPARED_BANNER}"${business.isDemo ? ' and then "> DEMO DATA: the business and all details in this report are fictional."' : ""}. Output only the document.`,
        },
        {
          role: "user",
          content: JSON.stringify({
            incident: { ...incident, typeLabel: INCIDENT_TYPE_LABEL[incident.type] },
            business,
            estimatedLosses: impacts.map((r) => ({ total: r.totalImpact, revenueLoss: r.revenueLoss, damagedStock: r.damagedStock, additionalExpenses: r.additionalExpenses })),
          }),
        },
      ],
    });
    let content = (message.content ?? "").trim();
    if (!content) throw new Error("empty");
    if (!content.includes("NOT SUBMITTED")) content = `> ${PREPARED_BANNER}\n\n${content}`;
    return NextResponse.json({ content, generatedBy: "grok", model });
  } catch (e) {
    return NextResponse.json({ content: template, generatedBy: "template", grokError: e instanceof Error ? e.message : "Grok failed" });
  }
}
