import { cn } from "@/lib/utils";
import * as React from "react";

const tones = {
  neutral: "bg-navy-50 text-navy-700 ring-navy-100",
  teal: "bg-brand-50 text-brand-800 ring-brand-200",
  orange: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  navy: "bg-navy-900 text-white ring-navy-900",
  blue: "bg-sky-50 text-sky-800 ring-sky-200",
  violet: "bg-violet-50 text-violet-800 ring-violet-200",
} as const;
export type BadgeTone = keyof typeof tones;

export function Badge({ tone = "neutral", className, dot, ...p }: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone; dot?: boolean }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", tones[tone], className)}
      {...p}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden />}
      {p.children}
    </span>
  );
}
