import { Slot } from "./slot";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import * as React from "react";

const variants = {
  primary: "bg-brand-500 text-white shadow-sm hover:bg-brand-600 active:bg-brand-700",
  navy: "bg-navy-900 text-white shadow-sm hover:bg-navy-800",
  secondary: "border border-navy-100 bg-white text-navy-800 shadow-sm hover:border-navy-200 hover:bg-navy-50",
  ghost: "text-navy-700 hover:bg-navy-50",
  danger: "bg-critical text-white shadow-sm hover:bg-red-600",
  warning: "bg-alert text-navy-900 shadow-sm hover:bg-amber-400",
  link: "text-brand-700 underline-offset-4 hover:underline px-0 h-auto",
} as const;
const sizes = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-base gap-2 rounded-xl",
  icon: "h-9 w-9 rounded-lg",
} as const;

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  loading?: boolean;
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", loading, disabled, children, asChild, ...props },
  ref,
) {
  const cls = cn(
    "inline-flex shrink-0 items-center justify-center font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
    variants[variant],
    sizes[size],
    className,
  );
  if (asChild) return <Slot className={cls}>{children}</Slot>;
  return (
    <button ref={ref} className={cls} disabled={disabled || loading} {...props}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});
