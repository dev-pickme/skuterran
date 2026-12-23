import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export type ContributorReviewStatus = "not_requested" | "pending" | "approved" | "rejected";
export interface ContributorStatus { userId: string | null; enabled: boolean; reviewStatus: ContributorReviewStatus }

export async function getContributorStatus(): Promise<ContributorStatus> {
  if (!isSupabaseConfigured()) return { userId: null, enabled: false, reviewStatus: "not_requested" };
  const supabase = createClient();
  const { data: { session }, error: authError } = await supabase.auth.getSession();
  const user = session?.user;
  if (authError) throw new Error(authError.message);
  if (!user) return { userId: null, enabled: false, reviewStatus: "not_requested" };
  const { data, error } = await supabase.from("profiles")
    .select("is_contributor,contributor_status").eq("id", user.id).maybeSingle();
  if (error) throw new Error(error.message);
  return { userId: user.id, enabled: data?.is_contributor === true, reviewStatus: (data?.contributor_status as ContributorReviewStatus) || "not_requested" };
}

export async function setContributorStatus(enabled: boolean): Promise<ContributorStatus> {
  if (!isSupabaseConfigured()) throw new Error("Sign in to enable Contributor.");
  const supabase = createClient();
  const { data: { session }, error: authError } = await supabase.auth.getSession();
  const user = session?.user;
  if (authError || !user) throw new Error(authError?.message ?? "Sign in to enable Contributor.");
  const { error } = await supabase.rpc("set_contributor_request", { requested: enabled });
  if (error) throw new Error(error.message);
  const status = await getContributorStatus();
  if (status.userId !== user.id || (status.reviewStatus === "not_requested" && enabled)) throw new Error("Could not save Contributor request.");
  return status;
}
