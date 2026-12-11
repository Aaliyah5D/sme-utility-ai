import { LogoMark } from "./logo";

export function LoadingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas" role="status" aria-live="polite">
      <div className="animate-pulse-ring rounded-[11px]">
        <LogoMark className="h-12 w-12" />
      </div>
      <p className="text-sm font-medium text-slate-500">Loading your workspace…</p>
    </div>
  );
}
