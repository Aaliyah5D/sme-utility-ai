"use client";

import { effectiveBillStatus, isUnresolved } from "@/lib/engine/derive";
import { useGuardian } from "@/lib/store/store";
import { cn } from "@/lib/utils";
import {
  Bell,
  BotMessageSquare,
  Calculator,
  History,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  Receipt,
  RotateCcw,
  Settings,
  Siren,
  X,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useConfirm } from "../ui/dialog";
import { Logo } from "./logo";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/guardian", label: "Guardian AI", icon: BotMessageSquare, highlight: true },
  { href: "/electricity", label: "Electricity", icon: Zap },
  { href: "/bills", label: "Utility Bills", icon: Receipt, badge: "bills" as const },
  { href: "/incidents", label: "Incident Reporting", icon: Siren, badge: "incidents" as const },
  { href: "/impact", label: "Business Impact", icon: Calculator },
  { href: "/history", label: "Incident History", icon: History },
  { href: "/recommendations", label: "Recommendations", icon: Lightbulb },
  { href: "/notifications", label: "Notifications", icon: Bell, badge: "notifications" as const },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, business, mode, resetDemo, signOut } = useGuardian();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { confirm, node } = useConfirm();

  const [prevPath, setPrevPath] = useState(pathname);
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setOpen(false);
  }

  const counts = {
    bills: state.bills.filter((b) => effectiveBillStatus(b) === "overdue").length,
    incidents: state.incidents.filter(isUnresolved).length,
    notifications: state.notifications.filter((n) => !n.read).length,
  };

  const onReset = async () => {
    if (await confirm("Reset demo data?", "All changes you made in demo mode will be replaced with the original Khanyisa Corner Store data.", "Reset demo")) resetDemo();
  };

  const sidebar = (
    <nav aria-label="Main" className="flex h-full flex-col">
      <div className="px-5 pb-5 pt-6">
        <Link href="/dashboard" aria-label="SME Utility Guardian home">
          <Logo />
        </Link>
      </div>
      <div className="mx-3 mb-4 rounded-xl bg-white/5 px-3 py-2.5 ring-1 ring-white/10">
        <div className="truncate text-sm font-semibold text-white">{business.name}</div>
        <div className="truncate text-[11px] text-navy-300">
          {business.category} · {business.city}
        </div>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const count = item.badge ? counts[item.badge] : 0;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors",
                  active ? "bg-brand-500/12 text-white" : "text-navy-200 hover:bg-white/5 hover:text-white",
                )}
              >
                {active && <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-brand-500" aria-hidden />}
                <item.icon className={cn("h-[18px] w-[18px]", active ? "text-brand-400" : "text-navy-400 group-hover:text-navy-200")} aria-hidden />
                <span className="flex-1">{item.label}</span>
                {item.highlight && !active && <span className="rounded-md bg-brand-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-brand-300">AI</span>}
                {count > 0 && (
                  <span
                    className={cn(
                      "min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-bold",
                      item.badge === "bills" ? "bg-critical text-white" : item.badge === "notifications" ? "bg-alert text-navy-900" : "bg-white/15 text-white",
                    )}
                    aria-label={`${count} ${item.badge === "bills" ? "overdue" : item.badge === "notifications" ? "unread" : "open"}`}
                  >
                    {count}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="space-y-1 border-t border-white/10 p-3">
        {mode === "demo" && (
          <button onClick={onReset} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-navy-200 hover:bg-white/5 hover:text-white">
            <RotateCcw className="h-4 w-4" aria-hidden /> Reset demo data
          </button>
        )}
        <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-navy-200 hover:bg-white/5 hover:text-white">
          <LogOut className="h-4 w-4" aria-hidden /> {mode === "demo" ? "Exit demo" : "Sign out"}
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-navy-900 lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/60" onClick={() => setOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-72 bg-navy-900 shadow-lift animate-fade-up">
            <button onClick={() => setOpen(false)} className="absolute right-3 top-5 rounded-lg p-1.5 text-navy-300 hover:bg-white/10" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        {mode === "demo" && (
          <div className="no-print flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-alert px-4 py-1.5 text-center text-xs font-semibold text-navy-900">
            <span className="rounded bg-navy-900 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-alert">Demo mode</span>
            Fictional business data for demonstration. Electricity purchases are simulated — no real money moves.
            <button onClick={onReset} className="underline underline-offset-2 hover:no-underline">
              Reset demo data
            </button>
          </div>
        )}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-navy-100/70 bg-canvas/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-navy-700 hover:bg-navy-50 lg:hidden" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-navy-900">{business.name}</p>
            <p className="hidden truncate text-[11px] text-slate-500 sm:block">
              {business.address}, {business.city}, {business.province}
            </p>
          </div>
          <Link
            href="/guardian"
            className="hidden items-center gap-2 rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-navy-800 sm:inline-flex"
          >
            <BotMessageSquare className="h-4 w-4 text-brand-400" aria-hidden /> Ask Guardian AI
          </Link>
          <Link href="/notifications" className="relative rounded-xl p-2.5 text-navy-700 hover:bg-navy-50" aria-label={`Notifications, ${counts.notifications} unread`}>
            <Bell className="h-5 w-5" />
            {counts.notifications > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-critical px-1 text-[9px] font-bold text-white">
                {counts.notifications}
              </span>
            )}
          </Link>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-800" aria-hidden>
            {business.ownerName
              .replace(/\(.*\)/, "")
              .trim()
              .split(/\s+/)
              .map((w) => w[0])
              .slice(0, 2)
              .join("")}
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
      {node}
    </div>
  );
}
