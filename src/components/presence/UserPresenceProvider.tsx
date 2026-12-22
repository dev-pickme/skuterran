"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

interface UserPresenceContextValue {
  isUserOnline: (userId: string) => boolean;
}

const UserPresenceContext = createContext<UserPresenceContextValue>({
  isUserOnline: () => false,
});

export function useUserPresence() {
  return useContext(UserPresenceContext);
}

export function UserPresenceProvider({ children }: { children: React.ReactNode }) {
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    let channel: RealtimeChannel | null = null;
    let generation = 0;

    const connectPresence = async (userId: string | null) => {
      const currentGeneration = ++generation;
      if (channel) {
        const previous = channel;
        channel = null;
        void supabase.removeChannel(previous);
      }
      if (!userId) {
        setOnlineUserIds(new Set());
        return;
      }

      const presenceChannel = supabase.channel("skuterran-online-users", {
        config: { presence: { key: userId } },
      });
      channel = presenceChannel;
      const syncOnlineUsers = () => {
        if (generation !== currentGeneration) return;
        setOnlineUserIds(new Set(Object.keys(presenceChannel.presenceState())));
      };
      presenceChannel
        .on("presence", { event: "sync" }, syncOnlineUsers)
        .subscribe((status) => {
          if (status === "SUBSCRIBED" && generation === currentGeneration) {
            void presenceChannel.track({ user_id: userId, online_at: new Date().toISOString() });
          }
        });
    };

    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (alive) void connectPresence(data.session?.user.id ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      void connectPresence(session?.user.id ?? null);
    });

    return () => {
      alive = false;
      generation += 1;
      subscription.unsubscribe();
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  const value = useMemo<UserPresenceContextValue>(() => ({
    isUserOnline: (userId) => onlineUserIds.has(userId),
  }), [onlineUserIds]);

  return <UserPresenceContext.Provider value={value}>{children}</UserPresenceContext.Provider>;
}
