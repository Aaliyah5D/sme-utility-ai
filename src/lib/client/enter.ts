"use client";
import { setModeCookie } from "../mode";
import { freshDemoState, loadLocal } from "../store/persistence";

/** Enter the fictional demo workspace (no account needed). */
export function enterDemo(): string {
  setModeCookie("demo");
  if (!loadLocal("demo")) freshDemoState();
  return "/dashboard";
}
