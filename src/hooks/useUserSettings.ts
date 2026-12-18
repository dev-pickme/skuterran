"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { UserSettings } from "@/types/database";

export const DEFAULT_SETTINGS: Omit<
  UserSettings,
  "id" | "user_id" | "created_at" | "updated_at"
> = {
  theme: "dark",
  distance_unit: "km",
  speed_unit: "kmh",
  language: "id",
  gps_accuracy_preference: "high",
  auto_save_trip: true,
  keep_screen_active: true,
  voice_navigation: false,
};

export function useUserSettings() {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const loadSettings = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      const { data } = await supabase
        .from("user_settings")
        .select("*")
        .eq("user_id", user.id)
        .single();

      if (data) {
        setSettings({
          theme: data.theme,
          distance_unit: data.distance_unit,
          speed_unit: data.speed_unit,
          language: data.language,
          gps_accuracy_preference: data.gps_accuracy_preference,
          auto_save_trip: data.auto_save_trip,
          keep_screen_active: data.keep_screen_active,
          voice_navigation: data.voice_navigation,
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateSettings = useCallback(
    async (patch: Partial<typeof DEFAULT_SETTINGS>) => {
      const next = { ...settings, ...patch };
      setSettings(next);

      if (!isSupabaseConfigured()) return true;
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return false;

      const { error } = await supabase
        .from("user_settings")
        .upsert({ user_id: user.id, ...next }, { onConflict: "user_id" });

      return !error;
    },
    [settings]
  );

  return { settings, loading, updateSettings, reload: loadSettings };
}
