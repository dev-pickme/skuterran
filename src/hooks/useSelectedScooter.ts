"use client";

import { useEffect, useState } from "react";
import { getScooterById, type ElectricScooter } from "@/data/scooters";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function useSelectedScooter() {
  const [scooter, setScooter] = useState<ElectricScooter | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const local = localStorage.getItem("skuterran_scooter_id");
        if (!cancelled) setScooter(getScooterById(local));
      } catch { /* Local storage may be unavailable. */ }
      if (!isSupabaseConfigured()) return;
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || cancelled) return;
        const { data, error } = await supabase.from("profiles")
          .select("scooter_id").eq("id", user.id).maybeSingle();
        if (!cancelled && !error && data) setScooter(getScooterById(data.scooter_id));
      } catch { /* Keep the locally saved scooter while offline. */ }
    };
    void load();
    window.addEventListener("focus", load);
    window.addEventListener("storage", load);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", load);
      window.removeEventListener("storage", load);
    };
  }, []);
  return scooter;
}
