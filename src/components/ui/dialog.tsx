"use client";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import * as React from "react";
import { createPortal } from "react-dom";

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const titleId = React.useId();
  React.useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    setTimeout(() => ref.current?.querySelector<HTMLElement>("input, select, textarea, button")?.focus(), 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-navy-950/50 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn("relative max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-lift animate-fade-up sm:max-w-lg sm:rounded-2xl", className)}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-navy-50 bg-white px-5 py-4">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-navy-900">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-navy-50" aria-label="Close dialog">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function useConfirm() {
  const [state, setState] = React.useState<{ title: string; body: string; action: string; resolve: (v: boolean) => void } | null>(null);
  const confirm = React.useCallback(
    (title: string, body: string, action = "Confirm") => new Promise<boolean>((resolve) => setState({ title, body, action, resolve })),
    [],
  );
  const close = (v: boolean) => { state?.resolve(v); setState(null); };
  const node = (
    <Dialog open={!!state} onClose={() => close(false)} title={state?.title ?? ""}>
      <p className="text-sm text-slate-600">{state?.body}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button className="h-10 rounded-xl border border-navy-100 px-4 text-sm font-semibold text-navy-700 hover:bg-navy-50" onClick={() => close(false)}>Cancel</button>
        <button className="h-10 rounded-xl bg-critical px-4 text-sm font-semibold text-white hover:bg-red-600" onClick={() => close(true)}>{state?.action}</button>
      </div>
    </Dialog>
  );
  return { confirm, node };
}
