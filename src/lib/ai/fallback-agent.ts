import "server-only";
import { effectiveBillStatus, isOpenComplaint, isUnresolved } from "../engine/derive";
import { calculateImpact, ESTIMATE_DISCLAIMER } from "../engine/impact";
import { INCIDENT_STATUS_LABEL, INCIDENT_TYPE_LABEL, UTILITY_TYPE_LABEL } from "../labels";
import type { AppState, Incident, Proposal, ToolTraceEntry } from "../types";
import { daysSince, dueLabel, formatDate, formatZAR } from "../utils";
import { runTool } from "./tools";

export interface AgentReply {
  reply: string;
  proposals: Proposal[];
  toolTrace: ToolTraceEntry[];
  suggestions: string[];
}

const has = (t: string, ...words: (string | RegExp)[]) => words.some((w) => (typeof w === "string" ? t.includes(w) : w.test(t)));

/** Parse amounts such as "R500", "r 1 200", "R1,200.50", "500 rand". */
function parseAmounts(text: string): number[] {
  const out: number[] = [];
  const re = /(?:r\s?(\d[\d\s,]*(?:[.,]\d{1,2})?))|(\d[\d\s,]*(?:\.\d{1,2})?)\s?(?:rand|zar)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = (m[1] ?? m[2]).replace(/\s/g, "");
    const normal = /,\d{1,2}$/.test(raw) ? raw.replace(/,(\d{1,2})$/, ".$1").replace(/,/g, "") : raw.replace(/,/g, "");
    const n = Number(normal);
    if (Number.isFinite(n) && n > 0) out.push(n);
  }
  return out;
}

function parseHours(text: string): number | null {
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i);
  return m ? Number(m[1].replace(",", ".")) : null;
}

function parseMeter(text: string): string | null {
  const m = text.match(/\b(DEMO-[A-Z0-9-]+|\d{11}|\d{13})\b/i);
  return m ? m[1].toUpperCase() : null;
}

const bullet = (lines: string[]) => lines.map((l) => `- ${l}`).join("\n");

/**
 * Deterministic agent used when Grok is not configured. It follows the same
 * workflow and guardrails, using the same tools, so the demo is fully usable.
 */
export async function fallbackAgent(userText: string, state: AppState, history: { role: string; content: string }[]): Promise<AgentReply> {
  const t = userText.toLowerCase();
  const trace: ToolTraceEntry[] = [];
  const proposals: Proposal[] = [];
  const b = state.business!;
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await runTool(name, args, state);
    trace.push({ tool: name, summary: r.summary });
    if (r.proposal) proposals.push(r.proposal);
    return r;
  };
  const lastAssistant = [...history].reverse().find((m) => m.role === "assistant")?.content.toLowerCase() ?? "";

  // ── Electricity purchase ───────────────────────────────
  const amountOnlyReply = /^\s*r?\s?\d[\d\s,.]*\s*(rand)?\s*$/i.test(userText) && lastAssistant.includes("how much electricity");
  const buyFollowUp = /\b(buy|purchase)\b/.test(t) && parseAmounts(userText).length > 0 && (lastAssistant.includes("how much electricity") || lastAssistant.includes("meter"));
  if (amountOnlyReply || buyFollowUp || has(t, "buy electricity", "buy more", "run out of electricity", "ran out of electricity", "out of electricity", "prepaid", "top up", "top-up", "recharge", /\btokens?\b/, /buy .*electric/)) {
    await call("list_electricity");
    const meter = parseMeter(userText) ?? b.electricityMeter ?? state.meters[0]?.meterNumber;
    const amount = amountOnlyReply ? Number(userText.replace(/[^\d.]/g, "")) : parseAmounts(userText)[0];
    if (!meter) {
      return {
        reply: "I can help you buy prepaid electricity. I don't have a meter number on record yet — please send me your prepaid meter number (it's printed on the meter and on old token slips).",
        proposals, toolTrace: trace, suggestions: ["My meter number is DEMO-METER-001"],
      };
    }
    const v = await call("validate_meter", { meter_number: meter });
    const vr = v.result as { valid: boolean; supported: boolean; supportInfo: string; mode: string };
    if (!vr.valid || !vr.supported) {
      return {
        reply: `I checked meter **${meter}** but it can't be used for a purchase:\n\n> ${vr.supportInfo}\n\nPlease double-check the number on the meter itself. If it's correct, contact your municipality's prepaid vending office.`,
        proposals, toolTrace: trace, suggestions: ["Use meter DEMO-METER-001 instead"],
      };
    }
    const ok = state.transactions.filter((x) => x.status === "successful").sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    const typical = ok.length ? Math.round(ok.slice(0, 5).reduce((s, x) => s + x.amount, 0) / Math.min(ok.length, 5) / 50) * 50 : 500;
    if (!amount) {
      return {
        reply: `Sorry you're without power — let's sort it out. Meter **${meter}** is valid and supported${vr.mode === "simulation" ? " *(simulation mode)*" : ""}.\n\nHow much electricity would you like to buy? ${ok.length ? `Your recent purchases averaged about **${formatZAR(typical, { whole: true })}**${ok[0] ? `, and the last one was on ${formatDate(ok[0].createdAt)}` : ""}.` : ""}`,
        proposals, toolTrace: trace, suggestions: [`Buy R${typical}`, "Buy R200", "Buy R1000"],
      };
    }
    const p = await call("propose_electricity_purchase", { meter_number: meter, amount });
    const pr = p.result as { prepared: boolean; reason?: string };
    if (!pr.prepared) return { reply: `I couldn't prepare that purchase: ${pr.reason ?? "invalid request"}. Amounts must be between R20 and R5 000.`, proposals, toolTrace: trace, suggestions: ["Buy R500"] };
    return {
      reply: `I've prepared a purchase of **${formatZAR(amount)}** for meter **${meter}**.\n\n${vr.mode === "simulation" ? "⚠️ **Simulation mode:** SIMcloud isn't connected, so confirming will run a *simulated* purchase. No real money will move and no real token will be issued.\n\n" : ""}**Nothing has been bought yet.** Review the card below and tap **Confirm purchase** to proceed, or **Cancel**.`,
      proposals, toolTrace: trace, suggestions: ["Show my electricity transactions"],
    };
  }

  // ── Water disconnected / interruption ───────────────────
  if (has(t, "water") && has(t, "disconnect", "no water", "cut", "off", "interrupt", "dry", "not working")) {
    const bills = await call("list_utility_bills", { utility_type: "water" });
    const list = (bills.result as { bills: { effectiveStatus: string; amount: number; dueDate: string; accountNumber: string }[] }).bills;
    const overdue = list.filter((x) => x.effectiveStatus === "overdue");
    await call("propose_incident_report", {
      type: "water_interruption",
      title: "Water supply interrupted",
      location: `${b.address}, ${b.city}`,
      description: `Owner reports: "${userText.slice(0, 400)}"`,
      severity: "high",
      duration_hours: parseHours(userText) ?? 0,
      affected_activities: ["Cleaning & hygiene", "Food preparation"],
    });
    const cause = overdue.length
      ? `⚠️ Your water account has **${overdue.length} overdue bill${overdue.length > 1 ? "s" : ""}** (${overdue.map((x) => `${formatZAR(x.amount)} due ${formatDate(x.dueDate)}`).join(", ")}). A disconnection could be credit control — contact the municipality's billing office and settle or arrange payment.`
      : `Your recorded water bills are **not overdue**, so this is more likely a supply fault or maintenance than a credit-control disconnection.`;
    return {
      reply: `I'm sorry — no water makes trading really hard. Here's what I found and what to do:\n\n${cause}\n\n**Next steps**\n${bullet([
        "Check with neighbours whether they also have no water (area-wide fault vs. your connection only).",
        "Report it to your municipality's water fault line and **write down the reference number** you're given.",
        "Keep receipts for bottled water or other extra costs so we can include them in your loss estimate.",
      ])}\n\nI've prepared an incident record below so you have a documented history. Confirm it to save it as a draft — it is **not** submitted to the municipality automatically.`,
      proposals, toolTrace: trace, suggestions: ["Calculate how much I lost", "Which of my bills are overdue?"],
    };
  }

  // ── Loss calculation ─────────────────────────────────────
  if (has(t, "lost", "loss", "how much money", "cost me", "damaged stock", "fridge", "spoil", "stock")) {
    const incs = await call("list_incidents", { type: has(t, "water") ? "water_interruption" : "electricity_outage" });
    const list = (incs.result as { incidents: { id: string; title: string; occurredAt: string; durationHours: number; type: string; estimatedLoss: number | null }[] }).incidents
      .sort((x, y) => y.occurredAt.localeCompare(x.occurredAt));
    const recent = list[0] && daysSince(list[0].occurredAt) <= 3 ? list[0] : undefined;
    const amounts = parseAmounts(userText);
    const hoursGiven = parseHours(userText);
    const stockMention = has(t, "fridge", "stock", "spoil", "damaged");
    const stock = stockMention ? amounts[0] ?? 0 : 0;
    const existing = recent ? state.impacts.filter((r) => r.incidentId === recent.id) : [];
    // Only link to the recent incident if it has no estimate yet — avoids double-counting.
    const incidentId = recent && !existing.length ? recent.id : undefined;
    const hours = hoursGiven ?? (incidentId ? recent!.durationHours : 0);
    const stockOnly = !hours && stock > 0;

    if (!hours && !stock && !existing.length) {
      return {
        reply: "I can estimate that for you. How many hours were you unable to trade normally? If you lost stock, tell me its value too, e.g. *\"6 hours, R1 500 stock\"*.",
        proposals, toolTrace: trace, suggestions: ["It lasted 6 hours and I lost R1500 of stock"],
      };
    }
    if (existing.length && !amounts.length && !hoursGiven) {
      const r = existing[0];
      return {
        reply: `You've already saved an estimate for **${recent!.title}** (${formatDate(recent!.occurredAt)}):\n\n${bullet([
          `Revenue loss: **${formatZAR(r.revenueLoss)}** (${r.durationHours} h × ${formatZAR(r.hourlyRevenue)}/h)`,
          `Damaged stock: **${formatZAR(r.damagedStock)}**`,
          `Additional expenses: **${formatZAR(r.additionalExpenses)}**`,
          `**Total estimated impact: ${formatZAR(r.totalImpact)}**`,
        ])}\n\n_${ESTIMATE_DISCLAIMER}_`,
        proposals, toolTrace: trace, suggestions: ["Prepare a complaint report for this outage", "Show all unresolved complaints"],
      };
    }
    const calc = await call("calculate_business_impact", { duration_hours: hours, hourly_revenue: b.hourlyRevenue, missed_sales: 0, missed_sales_overlap: true, damaged_stock: stock, additional_expenses: 0, other_losses: 0 });
    const r = calc.result as ReturnType<typeof calculateImpact>;
    await call("propose_impact_record", {
      incident_id: incidentId, disruption_type: has(t, "water") ? "water_interruption" : "electricity_outage",
      duration_hours: hours, hourly_revenue: b.hourlyRevenue, damaged_stock: stock, missed_sales: 0, missed_sales_overlap: true, additional_expenses: 0, other_losses: 0,
      notes: `Estimated via Guardian AI from: "${userText.slice(0, 200)}"`,
    });
    return {
      reply: `${stockMention ? "Losing stock is painful — let's put a number on it so you can claim and plan. " : ""}${existing.length && stockMention ? `_Note: your estimate for **${recent!.title}** already includes ${formatZAR(existing[0].damagedStock)} of stock, so I've treated this as a separate loss and haven't linked it to that incident._\n\n` : ""}Here's the estimate${incidentId ? ` for **${recent!.title}**` : ""}${stockOnly ? "" : `, using your recorded average of **${formatZAR(b.hourlyRevenue)}/hour**`}:\n\n${bullet([
        stockOnly ? "Revenue loss: **not included** — tell me how many trading hours you lost to add it" : `Revenue loss: ${hours} h × ${formatZAR(b.hourlyRevenue)} = **${formatZAR(r.revenueLoss)}**`,
        `Damaged stock: **${formatZAR(r.damagedStock)}**${stockMention && !stock ? " _(tell me the value to include it)_" : ""}`,
        `**Total estimated impact: ${formatZAR(r.totalImpact)}**`,
      ])}\n\n_${ESTIMATE_DISCLAIMER}_\n\nConfirm the card below to save this estimate${incidentId ? " against the incident" : ""}. For a detailed breakdown with extra expenses, use the **Business Impact** page.`,
      proposals, toolTrace: trace, suggestions: stockOnly ? ["It lasted 4 hours and I lost R1200 of stock"] : ["Which of my utility bills are overdue?", "Show me all unresolved municipal complaints."],
    };
  }

  // ── Reminders / due dates ───────────────────────────────
  if (has(t, "remind", /\bdue\b/, "deadline", "when is my", "when's my") && !has(t, "overdue", "outstanding", "unpaid")) {
    const r = await call("get_upcoming_reminders", { days: 30 });
    const items = (r.result as { reminders: { utility: string; amount: number; dueDate: string; status: string; account: string }[] }).reminders;
    const focus = has(t, "electric") ? items.filter((x) => x.utility === "Electricity") : has(t, "water") ? items.filter((x) => x.utility === "Water") : items;
    if (!focus.length) {
      return { reply: "You have no unpaid bills due in the next 30 days on record. 🎉 When you record a new bill, I'll remind you automatically before it's due.", proposals, toolTrace: trace, suggestions: ["Record a new utility bill"] };
    }
    return {
      reply: `Here's what's coming up:\n\n${bullet(focus.map((x) => `**${x.utility}** (${x.account}): ${formatZAR(x.amount)} — ${x.status === "overdue" ? `**${dueLabel(x.dueDate)}** ⚠️` : `${dueLabel(x.dueDate)} (${formatDate(x.dueDate)})`}`))}\n\n🔔 In-app reminders are **on**: you'll see these in Notifications ${state.preferences.reminderDaysBefore} days before each due date (change this in Settings). I can't send SMS or email reminders yet, and I don't process bill payments — pay through your municipality's usual channels, then mark the bill as paid.`,
      proposals, toolTrace: trace, suggestions: ["Which of my utility bills are overdue?"],
    };
  }

  // ── Overdue / outstanding bills ─────────────────────────
  if (has(t, "overdue", "outstanding", "unpaid", "owe", "bills")) {
    const r = await call("list_utility_bills");
    const all = (r.result as { bills: { utilityType: keyof typeof UTILITY_TYPE_LABEL; amount: number; dueDate: string; effectiveStatus: string; accountNumber: string }[] }).bills;
    const overdue = all.filter((x) => x.effectiveStatus === "overdue");
    const unpaid = all.filter((x) => x.effectiveStatus === "unpaid");
    const total = [...overdue, ...unpaid].reduce((s, x) => s + x.amount, 0);
    return {
      reply: `${overdue.length ? `You have **${overdue.length} overdue bill${overdue.length > 1 ? "s" : ""}**:\n\n${bullet(overdue.map((x) => `**${UTILITY_TYPE_LABEL[x.utilityType]}** (${x.accountNumber}): ${formatZAR(x.amount)} — ${dueLabel(x.dueDate)}`))}` : "Good news — **no bills are overdue**."}${unpaid.length ? `\n\nUnpaid but not yet due:\n\n${bullet(unpaid.map((x) => `${UTILITY_TYPE_LABEL[x.utilityType]}: ${formatZAR(x.amount)} — ${dueLabel(x.dueDate)}`))}` : ""}\n\n**Total outstanding: ${formatZAR(total)}**${overdue.length ? "\n\nPrioritise the overdue account to avoid interest or service restrictions. If you've already paid, mark it *Pending verification* on the Utility Bills page and keep your proof of payment." : ""}`,
      proposals, toolTrace: trace, suggestions: ["Remind me when my water bill is due", "Show all unresolved municipal complaints"],
    };
  }

  // ── Report pothole / infrastructure ──────────────────────
  const reportType = has(t, "pothole") ? "pothole" : has(t, "sewer", "sewage", "drain") ? "sewer" : has(t, "streetlight", "street light", "cable", "pole", "pipe burst", "burst pipe", "leak") ? "damaged_infrastructure" : has(t, "outage", "no power", "power is off", "power cut", "loadshedding", "load shedding", "no electricity") ? "electricity_outage" : null;
  if (reportType && has(t, "report", "outside", "there is", "there's", "help", "pothole", "outage", "no power", "power")) {
    const titles: Record<string, string> = { pothole: "Pothole outside the business", sewer: "Sewer problem near the business", damaged_infrastructure: "Damaged municipal infrastructure", electricity_outage: "Electricity outage" };
    await call("propose_incident_report", {
      type: reportType,
      title: titles[reportType],
      location: `Outside ${b.address}, ${b.city}`,
      description: `Owner reports: "${userText.slice(0, 400)}"`,
      severity: reportType === "electricity_outage" || reportType === "sewer" ? "high" : "medium",
      duration_hours: parseHours(userText) ?? 0,
      affected_activities: reportType === "pothole" ? ["Deliveries & stock collection", "Customer access to premises"] : reportType === "electricity_outage" ? ["Refrigeration & cold stock", "Card / mobile payments", "Lighting & trading hours"] : ["Customer access to premises"],
    });
    return {
      reply: `Let's get this documented properly. I've prepared ${/^[aeiou]/i.test(INCIDENT_TYPE_LABEL[reportType as Incident["type"]]) ? "an" : "a"} **${INCIDENT_TYPE_LABEL[reportType as Incident["type"]].toLowerCase()}** record at your business address.\n\n**To make the complaint strong:**\n${bullet([
        "Add a **photo** (Incident Reporting page) — include something for scale.",
        "Note exactly where it is (e.g. in front of the delivery bay).",
        "Describe how it affects your business (deliveries, customer access, safety).",
      ])}\n\nConfirm the card below to save it as a **draft**. From the incident page I can then generate a formal complaint report for you to lodge with the municipality — I can't submit it for you, and I'll never invent a reference number.`,
      proposals, toolTrace: trace, suggestions: ["Show all unresolved municipal complaints"],
    };
  }

  // ── Unresolved complaints ────────────────────────────────
  if (has(t, "unresolved", "complaint", "open incident", "incidents", "status of")) {
    const r = await call("list_incidents", { unresolved_only: true });
    const list = (r.result as { incidents: { title: string; status: Incident["status"]; severity: string; occurredAt: string; municipalReference: string | null; referenceSource: string | null; estimatedLoss: number | null }[] }).incidents;
    if (!list.length) return { reply: "You have **no unresolved incidents**. 🎉", proposals, toolTrace: trace, suggestions: [] };
    const lodged = state.incidents.filter(isOpenComplaint).length;
    return {
      reply: `You have **${list.length} unresolved incident${list.length > 1 ? "s" : ""}** (${lodged} lodged with the municipality):\n\n${bullet(list.map((i) => `**${i.title}** — ${INCIDENT_STATUS_LABEL[i.status]} · ${i.severity} · since ${formatDate(i.occurredAt)}${i.municipalReference ? ` · ref ${i.municipalReference}${i.referenceSource === "owner_supplied" ? " (owner-supplied)" : ""}` : " · no reference recorded"}${i.estimatedLoss ? ` · est. loss ${formatZAR(i.estimatedLoss)}` : ""}`))}\n\n${list.some((i) => i.status === "submitted") ? "Some complaints haven't been acknowledged yet — I can draft a follow-up message." : ""}`,
      proposals, toolTrace: trace, suggestions: ["Draft a follow-up message for the oldest complaint", "What should I prioritise?"],
    };
  }

  // ── Follow-up drafting ───────────────────────────────────
  if (has(t, "follow up", "follow-up", "followup", "draft", "escalate")) {
    await call("list_incidents", { status: "submitted" });
    const target = state.incidents.filter((i) => i.status === "submitted" || i.status === "acknowledged").sort((x, y) => x.createdAt.localeCompare(y.createdAt))[0];
    if (!target) return { reply: "There are no submitted complaints waiting on the municipality, so there's nothing to follow up on right now.", proposals, toolTrace: trace, suggestions: [] };
    const loss = state.impacts.filter((r) => r.incidentId === target.id).reduce((s, r) => s + r.totalImpact, 0);
    return {
      reply: `Here's a follow-up message for **${target.title}** (reported ${daysSince(target.createdAt)} days ago). Copy it into an email or WhatsApp to the municipal call centre:\n\n---\n\n**Subject:** Follow-up: ${INCIDENT_TYPE_LABEL[target.type]} at ${target.location}${target.municipalReference ? ` — Ref ${target.municipalReference}` : ""}\n\nGood day,\n\nI am following up on a ${INCIDENT_TYPE_LABEL[target.type].toLowerCase()} reported on ${formatDate(target.createdAt)}${target.municipalReference ? ` under reference **${target.municipalReference}**` : " (no reference number was provided at the time — please supply one)"}.\n\nLocation: ${target.location}\nBusiness: ${b.name}\n\nThe problem is affecting my business (${target.affectedActivities.join(", ").toLowerCase() || "trading"})${loss ? `, with estimated losses of about ${formatZAR(loss)} so far` : ""}. Please confirm the status of this complaint and the expected resolution date.\n\nKind regards,\n${b.ownerName.replace(" (fictional)", "")}\n${b.name}\n\n---\n\n_${target.municipalReference && target.referenceSource === "owner_supplied" ? "The reference number is the one you recorded; I haven't verified it with the municipality." : "Add your contact number before sending."}_`,
      proposals, toolTrace: trace, suggestions: ["Show all unresolved municipal complaints"],
    };
  }

  // ── Recommendations / priorities ─────────────────────────
  if (has(t, "recommend", "priorit", "advice", "reduce", "what should i", "prepare for", "summary", "how is my business")) {
    const r = await call("get_recommendations");
    const recs = r.result as { priority: string; title: string; detail: string }[];
    return {
      reply: recs.length
        ? `Based on your records, here's what I'd focus on:\n\n${recs.slice(0, 5).map((x, i) => `${i + 1}. **${x.title}** _(${x.priority})_\n   ${x.detail}`).join("\n")}\n\nSee the **Recommendations** page for the data behind each one.`
        : "Your records look healthy — no urgent actions right now.",
      proposals, toolTrace: trace, suggestions: ["Which of my utility bills are overdue?", "Show all unresolved municipal complaints"],
    };
  }

  // ── Electricity transaction history ───────────────────────
  if (has(t, "transaction", "purchase history", "my purchases", "electricity history")) {
    await call("list_electricity");
    const txs = [...state.transactions].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 6);
    if (!txs.length) return { reply: "You have no electricity transactions recorded yet.", proposals, toolTrace: trace, suggestions: ["I have run out of electricity. Help me buy more."] };
    return {
      reply: `Your latest electricity transactions:\n\n${bullet(txs.map((x) => `${formatDate(x.createdAt)} — **${formatZAR(x.amount)}** for ${x.meterNumber} · ${x.status.replace("_", " ")}${x.mode === "simulation" ? " _(simulated)_" : ""}${x.providerReference ? ` · ref ${x.providerReference}` : ""}${x.failureReason ? ` · ${x.failureReason}` : ""}`))}\n\nSimulated transactions are demonstrations only — no money moved and no real tokens were issued. See the **Electricity** page for the full history.`,
      proposals, toolTrace: trace, suggestions: ["Which of my utility bills are overdue?"],
    };
  }

  // ── Default help ─────────────────────────────────────────
  const overdueCount = state.bills.filter((x) => effectiveBillStatus(x) === "overdue").length;
  const open = state.incidents.filter(isUnresolved).length;
  const next = state.bills.filter((x) => effectiveBillStatus(x) === "unpaid").sort((x, y) => x.dueDate.localeCompare(y.dueDate))[0];
  trace.push({ tool: "snapshot", summary: "Read business snapshot" });
  return {
    reply: `Hi! I'm Guardian AI for **${b.name}**. Right now you have ${overdueCount ? `**${overdueCount} overdue bill${overdueCount > 1 ? "s" : ""}**` : "no overdue bills"}, ${open ? `**${open} open incident${open > 1 ? "s" : ""}**` : "no open incidents"}${next ? `, and your next bill (${UTILITY_TYPE_LABEL[next.utilityType].toLowerCase()}) is ${dueLabel(next.dueDate).toLowerCase()}` : ""}.\n\nI can help you:\n${bullet([
      "Buy prepaid electricity (with your confirmation)",
      "Track bills and due dates",
      "Report outages, water cuts, potholes and other problems",
      "Estimate what a disruption cost your business",
      "Follow up on unresolved municipal complaints",
    ])}\n\nWhat do you need help with?`,
    proposals, toolTrace: trace,
    suggestions: ["I have run out of electricity. Help me buy more.", "Which of my utility bills are overdue?", "Show me all unresolved municipal complaints."],
  };
}

