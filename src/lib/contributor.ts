import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export interface ContributorStatus { userId: string | null; enabled: boolean }

export async function getContributorStatus(): Promise<ContributorStatus> {
  if (!isSupabaseConfigured()) return { userId: null, enabled: false };
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) return { userId: null, enabled: false };
  const { data, error } = await supabase.from("profiles")
    .select("is_contributor").eq("id", user.id).maybeSingle();
  if (error) throw new Error(error.message);
  return { userId: user.id, enabled: data?.is_contributor === true };
}

export async function setContributorStatus(enabled: boolean): Promise<ContributorStatus> {
  if (!isSupabaseConfigured()) throw new Error("Sign in to enable Contributor.");
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error(authError?.message ?? "Sign in to enable Contributor.");
  const { data, error } = await supabase.from("profiles")
    .update({ is_contributor: enabled }).eq("id", user.id)
    .select("is_contributor").single();
  if (error) throw new Error(error.message);
  if (!data || data.is_contributor !== enabled) throw new Error("Could not save Contributor setting.");
  return { userId: user.id, enabled: data.is_contributor };
}
