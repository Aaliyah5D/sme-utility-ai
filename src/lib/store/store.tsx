"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { emptyState } from "../demo/seed";
import { deriveNotificationCandidates, mergeNotifications } from "../engine/notifications";
import { clearModeCookie, readModeCookie } from "../mode";
import { getSupabaseBrowser } from "../supabase/client";
import type {
  ActivityLog,
  AiInsight,
  AppMode,
  AppState,
  Business,
  ChatMessage,
  CollectionKey,
  Incident,
  Preferences,
} from "../types";
import { newId, nowIso } from "../utils";
import { freshDemoState, loadFromSupabase, loadLocal, saveLocal, supabaseWriter, type SupabaseWriter } from "./persistence";

type Item<K extends CollectionKey> = AppState[K][number];
type Status = "loading" | "ready" | "error";

export interface GuardianStore {
  state: AppState;
  business: Business;
  mode: AppMode;
  status: Status;
  upsert<K extends CollectionKey>(key: K, item: Item<K>): void;
  remove(key: CollectionKey, id: string): void;
  log(entry: Omit<ActivityLog, "id" | "createdAt"> & { createdAt?: string }): void;
  updateIncident(id: string, patch: Partial<Incident>, logDescription?: string, actor?: ActivityLog["actor"]): void;
  saveBusiness(b: Business): void;
  updatePreferences(p: Partial<Preferences>): void;
  addMessage(m: ChatMessage): void;
  updateMessage(id: string, patch: Partial<ChatMessage>): void;
  clearConversation(): void;
  markNotificationRead(id: string): void;
  markAllNotificationsRead(): void;
  setAiInsight(i: AiInsight | null): void;
  resetDemo(): void;
  signOut(): Promise<void>;
}

const Ctx = createContext<GuardianStore | null>(null);

export function GuardianProvider({ children, fallback }: { children: React.ReactNode; fallback: React.ReactNode }) {
  const router = useRouter();
  const [mode, setMode] = useState<AppMode | null>(null);
  const [state, setState] = useState<AppState>(emptyState);
  const [status, setStatus] = useState<Status>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const writer = useRef<SupabaseWriter | null>(null);
  const quotaWarned = useRef(false);

  // ── Initial load ───────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const m = readModeCookie() ?? "supabase";
      if (m === "demo" || m === "local") {
        const loaded = loadLocal(m) ?? (m === "demo" ? freshDemoState() : null);
        if (!loaded?.business) {
          router.replace(m === "local" ? "/onboarding" : "/sign-in");
          return;
        }
        if (cancelled) return;
        setMode(m);
        setState(loaded);
        setStatus("ready");
        return;
      }
      const sb = getSupabaseBrowser();
      if (!sb) {
        router.replace("/sign-in");
        return;
      }
      try {
        const res = await loadFromSupabase(sb);
        if (cancelled) return;
        if (res === "no_user") return router.replace("/sign-in");
        if (res === "no_business") return router.replace("/onboarding");
        writer.current = supabaseWriter(sb, res.business!.id);
        setMode("supabase");
        setState(res);
        setStatus("ready");
      } catch (e) {
        if (cancelled) return;
        setLoadError(e instanceof Error ? e.message : "Could not load your data");
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  // ── Local persistence ──────────────────────────────────
  useEffect(() => {
    if (status !== "ready" || (mode !== "demo" && mode !== "local")) return;
    const t = setTimeout(() => {
      if (!saveLocal(mode, state) && !quotaWarned.current) {
        quotaWarned.current = true;
        toast.error("Browser storage is full", {
          description: "Some changes (often large photos) could not be saved. Remove a photo or reset demo data.",
        });
      }
    }, 150);
    return () => clearTimeout(t);
  }, [state, mode, status]);

  const sync = useCallback((p: Promise<void> | undefined) => {
    p?.catch((e: Error) => toast.error("Could not sync to Supabase", { description: e.message }));
  }, []);

  // ── Notification derivation (reminders from stored due dates & statuses) ─
  useEffect(() => {
    if (status !== "ready") return;
    const merged = mergeNotifications(state.notifications, deriveNotificationCandidates(state));
    if (!merged) return;
    const removed = state.notifications.filter((n) => !merged.some((m) => m.id === n.id)).map((n) => n.id);
    // Intentional: this effect syncs derived reminders into persisted storage (local or Supabase).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState((s) => ({ ...s, notifications: merged }));
    if (writer.current) {
      sync(writer.current.removeMany("notifications", removed));
      merged.forEach((n) => sync(writer.current?.upsert("notifications", n)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, state.bills, state.incidents, state.transactions, state.impacts, state.preferences]);

  const upsert = useCallback(
    <K extends CollectionKey>(key: K, item: Item<K>) => {
      setState((s) => {
        const list = s[key] as Item<K>[];
        const idx = list.findIndex((x) => x.id === item.id);
        const next = idx >= 0 ? list.map((x, i) => (i === idx ? item : x)) : [item, ...list];
        return { ...s, [key]: next };
      });
      sync(writer.current?.upsert(key, item));
    },
    [sync],
  );

  const remove = useCallback(
    (key: CollectionKey, id: string) => {
      setState((s) => ({ ...s, [key]: (s[key] as { id: string }[]).filter((x) => x.id !== id) }));
      sync(writer.current?.remove(key, id));
    },
    [sync],
  );

  const log = useCallback<GuardianStore["log"]>(
    (entry) => upsert("activity", { ...entry, id: newId(), createdAt: entry.createdAt ?? nowIso() }),
    [upsert],
  );

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const updateIncident = useCallback<GuardianStore["updateIncident"]>(
    (id, patch, logDescription, actor = "owner") => {
      const current = stateRef.current.incidents.find((i) => i.id === id);
      if (!current) return;
      const next: Incident = { ...current, ...patch, updatedAt: nowIso() };
      if (patch.status === "resolved" && !current.resolvedAt) next.resolvedAt = nowIso();
      upsert("incidents", next);
      if (logDescription) {
        log({
          entityType: "incident",
          entityId: id,
          incidentId: id,
          action: patch.status && patch.status !== current.status ? "status_changed" : "updated",
          description: logDescription,
          actor,
        });
      }
    },
    [upsert, log],
  );

  const saveBusiness = useCallback(
    (b: Business) => {
      setState((s) => ({ ...s, business: b }));
      sync(writer.current?.saveBusiness(b, stateRef.current.preferences, stateRef.current.aiInsight));
    },
    [sync],
  );

  const updatePreferences = useCallback(
    (p: Partial<Preferences>) => {
      const prefs = { ...stateRef.current.preferences, ...p };
      setState((s) => ({ ...s, preferences: prefs }));
      if (stateRef.current.business) sync(writer.current?.saveBusiness(stateRef.current.business, prefs, stateRef.current.aiInsight));
    },
    [sync],
  );

  const setAiInsight = useCallback(
    (i: AiInsight | null) => {
      setState((s) => ({ ...s, aiInsight: i }));
      if (stateRef.current.business) sync(writer.current?.saveBusiness(stateRef.current.business, stateRef.current.preferences, i));
    },
    [sync],
  );

  const addMessage = useCallback((m: ChatMessage) => upsert("messages", m), [upsert]);
  const updateMessage = useCallback(
    (id: string, patch: Partial<ChatMessage>) => {
      const cur = stateRef.current.messages.find((m) => m.id === id);
      if (cur) upsert("messages", { ...cur, ...patch });
    },
    [upsert],
  );
  const clearConversation = useCallback(() => {
    const ids = stateRef.current.messages.map((m) => m.id);
    setState((s) => ({ ...s, messages: [] }));
    sync(writer.current?.removeMany("messages", ids));
  }, [sync]);

  const markNotificationRead = useCallback(
    (id: string) => {
      const n = stateRef.current.notifications.find((x) => x.id === id);
      if (n && !n.read) upsert("notifications", { ...n, read: true });
    },
    [upsert],
  );
  const markAllNotificationsRead = useCallback(() => {
    stateRef.current.notifications.filter((n) => !n.read).forEach((n) => upsert("notifications", { ...n, read: true }));
  }, [upsert]);

  const resetDemo = useCallback(() => {
    if (mode !== "demo") return;
    setState(freshDemoState());
    toast.success("Demo data reset", { description: "Khanyisa Corner Store has been restored to its starting state." });
  }, [mode]);

  const signOut = useCallback(async () => {
    const sb = getSupabaseBrowser();
    if (mode === "supabase" && sb) await sb.auth.signOut();
    clearModeCookie();
    router.replace("/");
  }, [mode, router]);

  const ready = status === "ready" && Boolean(state.business) && mode !== null;
  const value = useMemo<GuardianStore>(() => {
    return {
      state,
      business: state.business!,
      mode: mode ?? "demo",
      status,
      upsert,
      remove,
      log,
      updateIncident,
      saveBusiness,
      updatePreferences,
      addMessage,
      updateMessage,
      clearConversation,
      markNotificationRead,
      markAllNotificationsRead,
      setAiInsight,
      resetDemo,
      signOut,
    };
  }, [state, mode, status, upsert, remove, log, updateIncident, saveBusiness, updatePreferences, addMessage, updateMessage, clearConversation, markNotificationRead, markAllNotificationsRead, setAiInsight, resetDemo, signOut]);

  if (status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-navy-900">We couldn&apos;t load your workspace</h1>
          <p className="mt-2 text-sm text-slate-600">{loadError}</p>
          <button className="mt-4 rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (!ready) return <>{fallback}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGuardian(): GuardianStore {
  const v = useContext(Ctx);
  if (!v) throw new Error("useGuardian must be used inside GuardianProvider");
  return v;
}
