import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { cacheTrips, readCachedTrips } from "@/lib/trip-outbox";

const ADMIN_EMAIL = "ghffrnyrms@gmail.com";

export function isSkuterranAdminEmail(email?: string | null) {
  return email?.trim().toLowerCase() === ADMIN_EMAIL;
}

export async function getSkuterranAdminStatus() {
  if (!isSupabaseConfigured()) return { isAdmin: false, userId: null as string | null };
  const { data: { user }, error } = await createClient().auth.getUser();
  if (error) throw new Error(error.message);
  return { isAdmin: isSkuterranAdminEmail(user?.email), userId: user?.id ?? null };
}

export async function deleteTripAsAdmin(tripId: string) {
  const status = await getSkuterranAdminStatus();
  if (!status.isAdmin) throw new Error("Admin access is required to delete trips.");
  const { error } = await createClient().from("trips").delete().eq("id", tripId);
  if (error) throw new Error(error.message);
  if (status.userId) cacheTrips(status.userId, readCachedTrips(status.userId).filter((trip) => trip.id !== tripId));
}
