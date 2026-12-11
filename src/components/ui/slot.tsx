import * as React from "react";
import { cn } from "@/lib/utils";

/** Minimal Slot: merges className onto a single child element (e.g. <Link>). */
export function Slot({ children, className }: { children: React.ReactNode; className?: string }) {
  if (!React.isValidElement<{ className?: string }>(children)) return null;
  return React.cloneElement(children, { className: cn(className, children.props.className) });
}
