"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, PageHeader, Tabs } from "@/components/ui/misc";
import { useGuardian } from "@/lib/store/store";
import type { NotificationKind } from "@/lib/types";
import { cn, formatDateTime, relativeTime } from "@/lib/utils";
import { AlertOctagon, Bell, BellOff, CalendarClock, CheckCheck, Lightbulb, Siren, Zap, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

const KIND: Record<NotificationKind, { icon: LucideIcon; group: "bills" | "incidents" | "electricity" | "ai" }> = {
  bill_due: { icon: CalendarClock, group: "bills" },
  bill_overdue: { icon: AlertOctagon, group: "bills" },
  incident_unresolved: { icon: Siren, group: "incidents" },
  incident_high_priority: { icon: Siren, group: "incidents" },
  incident_follow_up: { icon: Siren, group: "incidents" },
  purchase_failed: { icon: Zap, group: "electricity" },
  ai_recommendation: { icon: Lightbulb, group: "ai" },
};

export default function NotificationsPage() {
  const { state, markNotificationRead, markAllNotificationsRead } = useGuardian();
  const [tab, setTab] = useState<"all" | "unread" | "bills" | "incidents" | "electricity" | "ai">("all");
  const list = state.notifications.filter((n) => (tab === "all" ? true : tab === "unread" ? !n.read : KIND[n.kind].group === tab));
  const unread = state.notifications.filter((n) => !n.read).length;
  const count = (g: string) => state.notifications.filter((n) => KIND[n.kind].group === g).length;

  return (
    <div>
      <PageHeader
        icon={Bell}
        title="Notifications"
        description="In-app reminders generated from your stored due dates, incident statuses and purchases. They clear automatically when the underlying issue is resolved."
        actions={<Button variant="secondary" onClick={markAllNotificationsRead} disabled={!unread}><CheckCheck className="h-4 w-4" /> Mark all as read</Button>}
      />
      <Tabs
        className="mb-4 max-w-full overflow-x-auto"
        value={tab}
        onChange={setTab}
        options={[
          { value: "all", label: "All", count: state.notifications.length },
          { value: "unread", label: "Unread", count: unread },
          { value: "bills", label: "Bills", count: count("bills") },
          { value: "incidents", label: "Incidents", count: count("incidents") },
          { value: "electricity", label: "Electricity", count: count("electricity") },
          { value: "ai", label: "AI", count: count("ai") },
        ]}
      />
      {list.length === 0 ? (
        <EmptyState icon={BellOff} title="You're all caught up" description="New reminders will appear here when bills approach their due date or incidents need attention." />
      ) : (
        <Card>
          <CardContent className="p-2">
            <ul className="divide-y divide-navy-50">
              {list.map((n) => {
                const Icon = KIND[n.kind].icon;
                const tone = n.severity === "critical" ? "bg-red-100 text-red-600" : n.severity === "high" ? "bg-amber-100 text-amber-700" : n.kind === "ai_recommendation" ? "bg-brand-100 text-brand-700" : "bg-sky-100 text-sky-700";
                return (
                  <li key={n.id}>
                    <Link href={n.href} onClick={() => markNotificationRead(n.id)} className={cn("flex items-start gap-3 rounded-xl px-3 py-3 transition hover:bg-navy-50/60", !n.read && "bg-brand-50/40")}>
                      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", tone)}><Icon className="h-4 w-4" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className={cn("text-sm text-navy-900", !n.read ? "font-bold" : "font-medium")}>{n.title}</p>
                          {!n.read && <span className="h-2 w-2 rounded-full bg-brand-500" aria-label="Unread" />}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                      </div>
                      <time dateTime={n.createdAt} title={formatDateTime(n.createdAt)} className="shrink-0 text-[11px] text-slate-400">{relativeTime(n.createdAt)}</time>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
