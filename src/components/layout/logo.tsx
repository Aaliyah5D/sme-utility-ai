import { cn } from "@/lib/utils";

/** Original mark: a shield (protection) carrying a lightning bolt (electricity) and a droplet (water). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("h-9 w-9", className)} aria-hidden>
      <rect width="40" height="40" rx="11" fill="#172A45" />
      <path d="M20 6.5 31 10.8v8.4c0 7.3-4.6 13-11 15.3-6.4-2.3-11-8-11-15.3v-8.4Z" fill="none" stroke="#12B8A6" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M21.6 11.5 15.4 21h4.6l-1.7 7.4 6.3-9.6h-4.6z" fill="#12B8A6" />
      <path d="M28.5 23.2c0 1.4-1.1 2.5-2.5 2.5s-2.5-1.1-2.5-2.5c0-1.5 2.5-4.2 2.5-4.2s2.5 2.7 2.5 4.2Z" fill="#DDF7F1" />
    </svg>
  );
}

export function Logo({ className, dark = true, tagline }: { className?: string; dark?: boolean; tagline?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <div className="leading-tight">
        <div className={cn("text-[15px] font-bold tracking-tight", dark ? "text-white" : "text-navy-900")}>
          SME Utility <span className="text-brand-500">Guardian</span>
        </div>
        {tagline && <div className={cn("text-[11px]", dark ? "text-navy-300" : "text-slate-500")}>Your business. Your utilities. Your peace of mind.</div>}
      </div>
    </div>
  );
}
