"use client";
import { useEffect, useState } from "react";
import type { IntegrationStatus } from "../types";

export interface IntegrationsResponse {
  grok: { status: IntegrationStatus; model: string | null };
  supabase: { status: IntegrationStatus };
  simcloud: { status: IntegrationStatus };
  municipal: { status: IntegrationStatus };
}

let cache: IntegrationsResponse | null = null;

export function useIntegrations() {
  const [data, setData] = useState<IntegrationsResponse | null>(cache);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (cache) return;
    fetch("/api/integrations/status")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: IntegrationsResponse) => {
        cache = j;
        setData(j);
      })
      .catch(() => setError(true));
  }, []);
  return { data, error };
}
