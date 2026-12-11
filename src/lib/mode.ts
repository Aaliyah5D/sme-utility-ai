import type { AppMode } from "./types";

export const MODE_COOKIE = "sug_mode";

/** Client-side: remember which workspace the visitor entered. Not an auth token. */
export function setModeCookie(mode: AppMode) {
  document.cookie = `${MODE_COOKIE}=${mode}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
}

export function clearModeCookie() {
  document.cookie = `${MODE_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

export function readModeCookie(): AppMode | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|;\s*)sug_mode=(demo|local|supabase)/);
  return (m?.[1] as AppMode) ?? null;
}
