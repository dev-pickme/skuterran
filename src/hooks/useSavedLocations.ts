"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { SavedLocation } from "@/types/database";

const LOCAL_KEY = "skuterran_saved_locations";

function readLocalLocations(): SavedLocation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedLocation[]) : [];
  } catch {
    return [];
  }
}

function writeLocalLocations(items: SavedLocation[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function useSavedLocations() {
  const [locations, setLocations] = useState<SavedLocation[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLocations = useCallback(async () => {
    const local = readLocalLocations();
    if (!isSupabaseConfigured()) {
      setLocations(local);
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLocations(local);
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("saved_locations")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (!error && data) {
        setLocations(data as SavedLocation[]);
        writeLocalLocations(data as SavedLocation[]);
      } else {
        setLocations(local);
      }
    } catch {
      setLocations(local);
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
    }): Promise<{ ok: boolean; alreadySaved?: boolean }> => {
      if (isLocationSaved(input.latitude, input.longitude)) {
        return { ok: true, alreadySaved: true };
      }

      const optimistic: SavedLocation = {
        id: `local-${Date.now()}`,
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
            data: { user },
          } = await supabase.auth.getUser();
          if (user) {
            const { data, error } = await supabase
              .from("saved_locations")
              .insert({
                user_id: user.id,
                name: input.name,
                display_name: input.display_name,
                icon: input.icon ?? "pin",
                latitude: input.latitude,
                longitude: input.longitude,
              })
              .select("*")
              .single();

            if (!error && data) {
              const next = [data as SavedLocation, ...locations];
              setLocations(next);
              writeLocalLocations(next);
              return { ok: true };
            }
          }
        } catch {
          // Fall through to local save
        }
      }

      const next = [optimistic, ...locations];
      setLocations(next);
      writeLocalLocations(next);
      return { ok: true };
    },
    [isLocationSaved, locations]
  );

  const removeLocation = useCallback(
    async (id: string) => {
      const next = locations.filter((l) => l.id !== id);
      setLocations(next);
      writeLocalLocations(next);

      if (isSupabaseConfigured() && !id.startsWith("local-")) {
        try {
          const supabase = createClient();
          await supabase.from("saved_locations").delete().eq("id", id);
        } catch {
          // Ignore if offline or table missing
        }
      }
    },
    [locations]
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
      writeLocalLocations(next);

      if (isSupabaseConfigured() && !id.startsWith("local-")) {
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
            .eq("id", id);

          if (error && patch.icon !== undefined) {
            // Fallback if icon column hasn't been migrated yet
            delete payload.icon;
            await supabase
              .from("saved_locations")
              .update(payload)
              .eq("id", id);
          }
        } catch {
          // Ignore if offline or table missing
        }
      }
      return true;
    },
    [locations]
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
