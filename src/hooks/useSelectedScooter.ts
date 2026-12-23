"use client";

import { useEffect, useState } from "react";
import { getScooterById, type ElectricScooter } from "@/data/scooters";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

function mapScooter(row: Record<string, unknown>): ElectricScooter {
  return {
    id: String(row.id), brand: String(row.brand), model: String(row.model),
    maxSpeedKmh: Number(row.max_speed_kmh), rangeKm: Number(row.range_km),
    motorPower: String(row.motor_power || "-"), battery: String(row.battery || "-"),
    weightKg: Number(row.weight_kg), tire: String(row.tire || "-"),
    category: row.category as ElectricScooter["category"],
    imageUrl: typeof row.image_url === "string" ? row.image_url : null,
  };
}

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
        const { data: { session } } = await supabase.auth.getSession();
        const user = session?.user;
        if (!user || cancelled) return;
        const { data, error } = await supabase.from("profiles")
          .select("scooter_id").eq("id", user.id).maybeSingle();
        if (!cancelled && !error && data) {
          const { data: catalog } = await supabase.from("scooters").select("*").eq("id", data.scooter_id).maybeSingle();
          if (catalog && !cancelled) setScooter(mapScooter(catalog as Record<string, unknown>));
          else if (!cancelled) setScooter(getScooterById(data.scooter_id));
        }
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
