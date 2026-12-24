"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getContributorStatus, setContributorStatus, type ContributorStatus } from "@/lib/contributor";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

const CHANGED = "skuterran-contributor-changed";
export function useContributor() {
  const [status, setStatus] = useState<ContributorStatus>({ userId: null, enabled: false, reviewStatus: "not_requested" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const saveLock = useRef(false);
  const hasLoaded = useRef(false);
  const reload = useCallback(async () => {
    const id = ++request.current;
    if (!hasLoaded.current) setLoading(true);
    try {
      const next = await getContributorStatus();
      if (id === request.current) {
        hasLoaded.current = true;
        setStatus(next);
        setError(null);
      }
    } catch (err) {
      if (id === request.current) {
        hasLoaded.current = true;
        setStatus({ userId: null, enabled: false, reviewStatus: "not_requested" });
        setError(err instanceof Error ? err.message : "Unable to check Contributor status.");
      }
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void reload();
    const refresh = () => { if (!saveLock.current) void reload(); };
    window.addEventListener("focus", refresh);
    window.addEventListener(CHANGED, refresh);
    const subscription = isSupabaseConfigured()
      ? createClient().auth.onAuthStateChange(() => { setTimeout(() => { void reload(); }, 0); }).data.subscription : null;
    return () => {
      request.current += 1;
      window.removeEventListener("focus", refresh);
      window.removeEventListener(CHANGED, refresh);
      subscription?.unsubscribe();
    };
  }, [reload]);
  const update = async (enabled: boolean) => {
    if (saveLock.current) return false;
    saveLock.current = true;
    setSaving(true);
    request.current += 1;
    try {
      const next = await setContributorStatus(enabled);
      setStatus(next);
      setError(null);
      window.dispatchEvent(new Event(CHANGED));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save Contributor setting.");
      return false;
    } finally {
      saveLock.current = false;
      setSaving(false);
      setLoading(false);
    }
  };
  return { ...status, loading, saving, error, update, reload };
}
