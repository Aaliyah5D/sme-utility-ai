"use client";
import { useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};

/** Read a Web Storage value without hydration mismatches (null on the server). */
export function useStorageValue(area: "local" | "session", key: string): string | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => (area === "local" ? localStorage : sessionStorage).getItem(key),
    () => undefined,
  );
}
