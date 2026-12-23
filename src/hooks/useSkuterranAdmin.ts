"use client";

import { useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { isSkuterranAdminEmail } from "@/lib/admin";

export function useSkuterranAdmin() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!isSupabaseConfigured()) { setLoading(false); return; }
    const supabase = createClient();
    const refresh = async () => {
      const { data } = await supabase.auth.getSession();
      setIsAdmin(isSkuterranAdminEmail(data.session?.user.email));
      setLoading(false);
    };
    void refresh();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAdmin(isSkuterranAdminEmail(session?.user.email));
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, []);
  return { isAdmin, loading };
}
