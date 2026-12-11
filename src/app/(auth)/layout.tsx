import { Logo } from "@/components/layout/logo";
import { BotMessageSquare, Calculator, ShieldCheck, Siren } from "lucide-react";
import Link from "next/link";

const POINTS = [
  { icon: BotMessageSquare, text: "Guardian AI, powered by Grok, handles utility admin in plain language" },
  { icon: Siren, text: "Report outages, water cuts and potholes with structured complaints" },
  { icon: Calculator, text: "See exactly what each disruption cost your business" },
  { icon: ShieldCheck, text: "Nothing is paid or submitted without your approval" },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative hidden overflow-hidden bg-navy-900 p-10 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -left-24 top-1/3 h-96 w-96 rounded-full bg-brand-500/15 blur-3xl" aria-hidden />
        <Link href="/" className="relative"><Logo tagline /></Link>
        <div className="relative mt-auto">
          <h2 className="max-w-md text-3xl font-bold leading-tight tracking-tight">Keep the lights on, the taps running and the till ringing.</h2>
          <ul className="mt-8 space-y-4">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-start gap-3 text-sm text-navy-200">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-brand-400 ring-1 ring-white/10"><p.icon className="h-4 w-4" /></span>
                <span className="pt-1.5">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-10 text-[11px] text-navy-400">Built for South African spaza shops, salons, cafés, workshops and independent retailers.</p>
      </aside>
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <Link href="/" className="mb-8 lg:hidden"><Logo dark={false} /></Link>
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center">{children}</div>
      </main>
    </div>
  );
}
