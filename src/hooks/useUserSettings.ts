"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { ThemePreference, UserSettings } from "@/types/database";

const LOCAL_SETTINGS_KEY = "skuterran_user_settings";
let sharedSettingsRequest: Promise<typeof DEFAULT_SETTINGS | null> | null = null;

export const DEFAULT_SETTINGS: Omit<
  UserSettings,
  "id" | "user_id" | "created_at" | "updated_at"
> = {
  theme: "dark",
  distance_unit: "km",
  speed_unit: "kmh",
  language: "en",
  gps_accuracy_preference: "high",
  auto_save_trip: true,
  keep_screen_active: true,
  voice_navigation: false,
};

export function applyThemePreference(theme: ThemePreference) {
  if (typeof window === "undefined") return;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved: "dark" | "light" =
    theme === "system" ? (prefersDark ? "dark" : "light") : theme;

  const root = document.documentElement;
  root.classList.remove("dark", "light");
  root.classList.add(resolved);
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
}

export function readCachedSettings(): typeof DEFAULT_SETTINGS {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function writeCachedSettings(value: typeof DEFAULT_SETTINGS) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function useUserSettings() {
  const [settings, setSettings] = useState<typeof DEFAULT_SETTINGS>(() =>
    readCachedSettings()
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    applyThemePreference(settings.theme);
    if (settings.theme !== "system" || typeof window === "undefined") return;

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => applyThemePreference("system");
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, [settings.theme]);

  const loadSettings = useCallback(async () => {
    const cached = readCachedSettings();
    setSettings(cached);
    applyThemePreference(cached.theme);

    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    try {
      if (!sharedSettingsRequest) {
        sharedSettingsRequest = (async () => {
          const supabase = createClient();
          const { data: { session } } = await supabase.auth.getSession();
          if (!session?.user) return null;
          const { data } = await supabase.from("user_settings").select("*").eq("user_id", session.user.id).single();
          if (!data) return null;
          return {
            theme: data.theme,
            distance_unit: data.distance_unit,
            speed_unit: data.speed_unit,
            language: data.language,
            gps_accuracy_preference: data.gps_accuracy_preference,
            auto_save_trip: data.auto_save_trip,
            keep_screen_active: data.keep_screen_active,
            voice_navigation: data.voice_navigation,
          } as typeof DEFAULT_SETTINGS;
        })();
        void sharedSettingsRequest.then(() => {}, () => {}).finally(() => { sharedSettingsRequest = null; });
      }
      const merged = await sharedSettingsRequest;
      if (merged) {
        setSettings(merged);
        writeCachedSettings(merged);
        applyThemePreference(merged.theme);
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
      writeCachedSettings(next);
      if (patch.theme) {
        applyThemePreference(patch.theme);
      }

      if (!isSupabaseConfigured()) return true;
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return true;

      const { error } = await supabase
        .from("user_settings")
        .upsert({ user_id: user.id, ...next }, { onConflict: "user_id" });

      return !error;
    },
    [settings]
  );

  return { settings, loading, updateSettings, reload: loadSettings };
}
