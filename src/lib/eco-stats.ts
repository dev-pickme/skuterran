import type { SupabaseClient } from "@supabase/supabase-js";
import type { LeaderboardEntry } from "@/types/database";

export function getCurrentWeekRange(): { startIso: string; endIso: string } {
  const now = new Date();
  const diffToMonday = (now.getDay() + 6) % 7;
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - diffToMonday,
    0,
    0,
    0,
    0
  );
  const end = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate() + 7,
    0,
    0,
    0,
    0
  );
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

function formatCompactDecimal(value: number): string {
  if (value >= 100) return value.toFixed(0);
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}

export interface EcoStats {
  co2Value: string;
  co2Unit: string;
  fuelValue: string;
  fuelUnit: string;
  costValue: string;
  costUnit: string;
}

/**
 * Estimates e-scooter commute savings relative to a petrol vehicle:
 * - ~0.12 kg CO2 saved per km
 * - ~0.04 L fuel saved per km (25 km/L equivalent)
 * - ~Rp 10,000 per liter saved
 */
export function computeEcoStats(totalDistM: number): EcoStats {
  const km = Math.max(0, totalDistM) / 1000;
  const co2SavedKg = km * 0.12;
  const fuelSavedL = km * 0.04;
  const costSavedIdr = Math.round(fuelSavedL * 10000);

  let costValue = "0";
  if (costSavedIdr >= 1_000_000) {
    costValue = `${(costSavedIdr / 1_000_000).toFixed(1)}M`;
  } else if (costSavedIdr >= 1_000) {
    costValue = `${(costSavedIdr / 1_000).toFixed(1)}K`;
  } else {
    costValue = String(costSavedIdr);
  }

  return {
    co2Value: formatCompactDecimal(co2SavedKg),
    co2Unit: "kg",
    fuelValue: formatCompactDecimal(fuelSavedL),
    fuelUnit: "L",
    costValue,
    costUnit: "IDR",
  };
}

export async function fetchUserWeekRank(
  supabase: SupabaseClient,
  targetUserId: string
): Promise<number | null> {
  try {
    const { startIso, endIso } = getCurrentWeekRange();
    const { data, error } = await supabase.rpc("get_monthly_leaderboard", {
      p_start: startIso,
      p_end: endIso,
    });
    if (error || !Array.isArray(data)) return null;
    const match = (data as LeaderboardEntry[]).find(
      (entry) => entry.user_id === targetUserId
    );
    return match ? Number(match.rank) : null;
  } catch {
    return null;
  }
}
