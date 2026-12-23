"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { SavedLocation } from "@/types/database";

const LOCAL_KEY_PREFIX = "skuterran_saved_locations";

function getCacheKey(userId: string | null): string {
  return userId
    ? `${LOCAL_KEY_PREFIX}_${userId}`
    : `${LOCAL_KEY_PREFIX}_local`;
}

function readLocalLocations(userId: string | null): SavedLocation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(getCacheKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedLocation[]) : [];
  } catch {
    return [];
  }
}

function writeLocalLocations(userId: string | null, items: SavedLocation[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(getCacheKey(userId), JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function useSavedLocations() {
  const [userId, setUserId] = useState<string | null>(null);
  const [locations, setLocations] = useState<SavedLocation[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLocations = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setUserId(null);
      setLocations(readLocalLocations(null));
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) {
        setUserId(null);
        setLocations([]);
        setLoading(false);
        return;
      }

      setUserId(user.id);
      const userCached = readLocalLocations(user.id);

      const { data, error } = await supabase
        .from("saved_locations")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (!error && data) {
        const rows = data as SavedLocation[];
        setLocations(rows);
        writeLocalLocations(user.id, rows);
      } else {
        setLocations(userCached);
      }
    } catch {
      setLocations([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLocations();
  }, [loadLocations]);

  const isLocationSaved = useCallback(
    (lat: number, lon: number) => {
      return locations.some(
        (loc) =>
          Math.abs(loc.latitude - lat) < 0.0005 &&
          Math.abs(loc.longitude - lon) < 0.0005
      );
    },
    [locations]
  );

  const saveLocation = useCallback(
    async (input: {
      name: string;
      display_name: string;
      icon?: string;
      latitude: number;
      longitude: number;
    }): Promise<{ ok: boolean; alreadySaved?: boolean; errorMessage?: string }> => {
      if (isLocationSaved(input.latitude, input.longitude)) {
        return { ok: true, alreadySaved: true };
      }

      const optimistic: SavedLocation = {
        id: `local-${Date.now()}`,
        user_id: userId ?? undefined,
        name: input.name,
        display_name: input.display_name,
        icon: input.icon ?? "pin",
        latitude: input.latitude,
        longitude: input.longitude,
        created_at: new Date().toISOString(),
      };

      if (isSupabaseConfigured()) {
        try {
          const supabase = createClient();
          const {
            data: { session },
          } = await supabase.auth.getSession();
          const user = session?.user;
          if (user) {
            const payload = {
              user_id: user.id,
              name: input.name,
              display_name: input.display_name,
              icon: input.icon ?? "pin",
              latitude: input.latitude,
              longitude: input.longitude,
            };

            let { data, error } = await supabase
              .from("saved_locations")
              .insert(payload)
              .select("*")
              .single();

            // Fallback if icon column hasn't been migrated yet
            if (error && error.message?.toLowerCase().includes("icon")) {
              const { icon: _omit, ...withoutIcon } = payload;
              void _omit;
              const retry = await supabase
                .from("saved_locations")
                .insert(withoutIcon)
                .select("*")
                .single();
              data = retry.data;
              error = retry.error;
            }

            if (!error && data) {
              const next = [data as SavedLocation, ...locations];
              setLocations(next);
              writeLocalLocations(user.id, next);
              return { ok: true };
            }
          }
        } catch {
          // Fall through to per-user cache
        }
      }

      const next = [optimistic, ...locations];
      setLocations(next);
      writeLocalLocations(userId, next);
      return { ok: true };
    },
    [isLocationSaved, locations, userId]
  );

  const removeLocation = useCallback(
    async (id: string) => {
      const next = locations.filter((l) => l.id !== id);
      setLocations(next);
      writeLocalLocations(userId, next);

      if (isSupabaseConfigured() && userId && !id.startsWith("local-")) {
        try {
          const supabase = createClient();
          await supabase
            .from("saved_locations")
            .delete()
            .eq("id", id)
            .eq("user_id", userId);
        } catch {
          // Ignore if offline or table missing
        }
      }
    },
    [locations, userId]
  );

  const updateLocation = useCallback(
    async (
      id: string,
      patch: {
        name: string;
        icon?: string;
        display_name?: string;
        latitude?: number;
        longitude?: number;
      }
    ) => {
      const trimmed = patch.name.trim();
      if (!trimmed) return false;

      const next = locations.map((l) =>
        l.id === id
          ? {
              ...l,
              name: trimmed,
              icon: patch.icon ?? l.icon ?? "pin",
              display_name: patch.display_name ?? l.display_name,
              latitude: patch.latitude ?? l.latitude,
              longitude: patch.longitude ?? l.longitude,
            }
          : l
      );
      setLocations(next);
      writeLocalLocations(userId, next);

      if (isSupabaseConfigured() && userId && !id.startsWith("local-")) {
        try {
          const supabase = createClient();
          const payload: Record<string, unknown> = { name: trimmed };
          if (patch.icon !== undefined) payload.icon = patch.icon;
          if (patch.display_name !== undefined) {
            payload.display_name = patch.display_name;
          }
          if (patch.latitude !== undefined) payload.latitude = patch.latitude;
          if (patch.longitude !== undefined) {
            payload.longitude = patch.longitude;
          }

          const { error } = await supabase
            .from("saved_locations")
            .update(payload)
            .eq("id", id)
            .eq("user_id", userId);

          if (error && patch.icon !== undefined) {
            delete payload.icon;
            await supabase
              .from("saved_locations")
              .update(payload)
              .eq("id", id)
              .eq("user_id", userId);
          }
        } catch {
          // Ignore if offline or table missing
        }
      }
      return true;
    },
    [locations, userId]
  );

  return {
    locations,
    loading,
    isLocationSaved,
    saveLocation,
    removeLocation,
    updateLocation,
    reload: loadLocations,
  };
}
