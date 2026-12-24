"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Loader2, MapPin, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useSkuterranAdmin } from "@/hooks/useSkuterranAdmin";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

type PendingSpot = {
  id: string;
  username: string | null;
  name: string | null;
  address: string;
  photos: string[] | null;
  charger_available: boolean;
  free_parking: boolean;
  has_canopy: boolean;
  location_type: string;
  created_at: string;
};
type ContributorRequest = {
  id: string;
  username: string | null;
  email: string | null;
  avatar_url: string | null;
  joined_at: string | null;
  contributor_requested_at: string | null;
};
type ApprovalTab = "parking" | "contributors";

export default function ApprovalPage() {
  const { isAdmin, loading: adminLoading } = useSkuterranAdmin();
  const { settings } = useUserSettings();
  const { showToast } = useToast();
  const isEn = settings.language === "en";
  const [spots, setSpots] = useState<PendingSpot[]>([]);
  const [contributorRequests, setContributorRequests] = useState<ContributorRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ApprovalTab>("parking");

  const load = useCallback(async () => {
    if (!isAdmin || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    const supabase = createClient();
    const [parkingResult, contributorResult] = await Promise.all([
      supabase.from("scooter_parking").select("*").eq("approval_status", "pending").order("created_at", { ascending: true }),
      supabase.rpc("get_pending_contributor_requests"),
    ]);
    if (parkingResult.error) showToast(parkingResult.error.message, "error");
    else setSpots((parkingResult.data ?? []) as PendingSpot[]);
    if (contributorResult.error) showToast(contributorResult.error.message, "error");
    else setContributorRequests((contributorResult.data ?? []) as ContributorRequest[]);
    setLoading(false);
  }, [isAdmin, showToast]);

  useEffect(() => {
    if (!adminLoading) void load();
  }, [adminLoading, load]);

  const reviewSpot = async (id: string, decision: "approved" | "rejected") => {
    setBusyId(id);
    const { error } = await createClient().rpc("review_parking_spot", { target_id: id, decision });
    setBusyId(null);
    if (error) {
      showToast(error.message, "error");
      return;
    }
    setSpots((current) => current.filter((spot) => spot.id !== id));
    showToast(decision === "approved"
      ? (isEn ? "Parking spot approved." : "Lokasi parkir disetujui.")
      : (isEn ? "Parking spot rejected." : "Lokasi parkir ditolak."), "success");
  };

  const reviewContributor = async (id: string, decision: "approved" | "rejected") => {
    setBusyId("contributor:" + id);
    const { error } = await createClient().rpc("review_contributor_request", { target_user_id: id, decision });
    setBusyId(null);
    if (error) {
      showToast(error.message, "error");
      return;
    }
    setContributorRequests((current) => current.filter((request) => request.id !== id));
    showToast(decision === "approved"
      ? (isEn ? "Contributor approved." : "Contributor disetujui.")
      : (isEn ? "Contributor request declined." : "Permintaan contributor ditolak."), "success");
  };

  const rejectText = isEn ? "Reject" : "Tolak";
  const approveText = isEn ? "Approve" : "Setujui";
  const actionButtons = (busy: boolean, onReject: () => void, onApprove: () => void) => (
    <div className="grid grid-cols-2 gap-2.5">
      <button
        type="button"
        disabled={busy}
        onClick={onReject}
        className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#F06464]/55 bg-white text-xs font-bold text-[#F06464] transition-colors hover:bg-[#F06464]/8 active:scale-[0.99] disabled:opacity-50"
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <X className="h-3.5 w-3.5" strokeWidth={2.25} />
        )}
        <span>{rejectText}</span>
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={onApprove}
        className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#37BD6B] text-xs font-bold text-white shadow-[0_2px_8px_rgba(55,189,107,0.22)] transition-colors hover:bg-[#2EA65D] active:scale-[0.99] disabled:opacity-50"
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
        )}
        <span>{approveText}</span>
      </button>
    </div>
  );

  if (adminLoading) {
    return <AppShell fullBleed hideNav><div className="flex min-h-dvh items-center justify-center bg-[#F3F5F7]"><Loader2 className="h-6 w-6 animate-spin text-[#37BD6B]" /></div></AppShell>;
  }
  if (!isAdmin) {
    return (
      <AppShell fullBleed hideNav>
        <div className="min-h-dvh bg-[#F3F5F7]">
          <header className="page-header-surface-fullbleed mx-auto w-full max-w-[402px] gap-2">
            <Link
              href="/home"
              aria-label={isEn ? "Back to Home" : "Kembali ke Home"}
              className="inline-flex h-10 w-10 -ml-2 shrink-0 items-center justify-center rounded-xl text-[#1C1C1E] transition-colors hover:bg-[#F3F5F7] hover:text-[#37BD6B]"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <h1 className="page-title truncate tracking-tight text-[#1C1C1E]">
              Approval
            </h1>
          </header>
          <p className="px-6 pt-8 text-sm text-[#768190]">
            {isEn ? "Admin access is required." : "Halaman ini hanya untuk admin."}
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell fullBleed hideNav>
      <div className="min-h-dvh bg-[#F3F5F7] pb-[max(16px,calc(env(safe-area-inset-bottom)+6px))]">
        <header className="page-header-surface-fullbleed mx-auto w-full max-w-[402px] gap-2">
          <Link
            href="/home"
            aria-label={isEn ? "Back to Home" : "Kembali ke Home"}
            className="inline-flex h-10 w-10 -ml-2 shrink-0 items-center justify-center rounded-xl text-[#1C1C1E] transition-colors hover:bg-[#F3F5F7] hover:text-[#37BD6B]"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="page-title truncate tracking-tight text-[#1C1C1E]">
            Approval
          </h1>
        </header>
        <main className="mx-auto w-full max-w-[402px] px-6 pt-5">
          <SegmentedTabs
            ariaLabel={isEn ? "Approval type" : "Jenis persetujuan"}
            value={activeTab}
            onChange={setActiveTab}
            items={[
              {
                id: "parking",
                label: isEn ? "Parking Spot" : "Parkiran",
                badge: spots.length,
              },
              {
                id: "contributors",
                label: "Contributor",
                badge: contributorRequests.length,
              },
            ]}
          />
          {loading ? (
            <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-[#37BD6B]" /></div>
          ) : activeTab === "parking" ? (
            spots.length === 0
              ? <div className="mt-5 rounded-2xl border border-dashed border-[#E6EAEF] bg-white px-4 py-8 text-center text-sm text-[#768190] shadow-[0_2px_10px_rgba(28,28,30,0.03)]">{isEn ? "No parking spot approvals waiting." : "Tidak ada parkiran yang menunggu persetujuan."}</div>
              : <div className="mt-5 space-y-3">
                {spots.map((spot) => {
                  const first = spot.address.split(",")[0]?.trim() || (isEn ? "Parking spot" : "Lokasi parkir");
                  const streetless = first.replace(/^Jl\.?\s*/i, "").replace(/\s+no\.?\s*\d+.*$/i, "").trim();
                  const title = spot.name?.trim() || (streetless ? `${streetless} Parking` : "Parking Spot");
                  const busy = busyId === spot.id;
                  return <article key={spot.id} className="rounded-2xl border border-[#E6EAEF] bg-white p-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
                    <div className="flex min-h-[70px] items-start gap-3">
                      {spot.photos?.[0]
                        ? <img src={spot.photos[0]} alt="" className="h-[70px] w-[70px] shrink-0 rounded-[14px] border border-[#E6EAEF] object-cover" />
                        : <span className="flex h-[70px] w-[70px] shrink-0 items-center justify-center rounded-[14px] border border-[#E6EAEF] bg-[#F3F5F7]"><MapPin className="h-6 w-6 text-[#929AA5]" /></span>}
                      <div className="min-w-0 flex-1 pt-0.5">
                        <h2 className="line-clamp-2 text-[14px] font-bold leading-[18px] text-[#1C1C1E]">{title}</h2>
                        <p className="mt-1 truncate text-xs leading-4 text-[#768190]">{spot.address}</p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {spot.charger_available && <span className="rounded-full border border-[#37BD6B]/35 bg-[#37BD6B]/10 px-2 py-1 text-[10px] font-semibold leading-none text-[#248A4D]">Charger</span>}
                          <span className="rounded-full border border-[#37BD6B]/35 bg-[#37BD6B]/10 px-2 py-1 text-[10px] font-semibold leading-none text-[#248A4D]">{spot.location_type === "indoor" ? "Indoor" : "Outdoor"}</span>
                          {spot.location_type === "outdoor" && spot.has_canopy && <span className="rounded-full border border-[#37BD6B]/35 bg-[#37BD6B]/10 px-2 py-1 text-[10px] font-semibold leading-none text-[#248A4D]">{isEn ? "Has Canopy" : "Ada Kanopi"}</span>}
                          {spot.free_parking && <span className="rounded-full border border-[#37BD6B]/35 bg-[#37BD6B]/10 px-2 py-1 text-[10px] font-semibold leading-none text-[#248A4D]">Free</span>}
                        </div>
                        <p className="mt-2 text-[10px] leading-3 text-[#768190]">{isEn ? "Submitted " : "Diajukan "}{new Date(spot.created_at).toLocaleString(isEn ? "en-GB" : "id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                      </div>
                    </div>
                    <div className="mt-3.5">{actionButtons(busy, () => void reviewSpot(spot.id, "rejected"), () => void reviewSpot(spot.id, "approved"))}</div>
                  </article>;
                })}
              </div>
          ) : contributorRequests.length === 0
            ? <div className="mt-5 rounded-2xl border border-dashed border-[#E6EAEF] bg-white px-4 py-8 text-center text-sm text-[#768190] shadow-[0_2px_10px_rgba(28,28,30,0.03)]">{isEn ? "No contributor requests waiting." : "Tidak ada permintaan contributor yang menunggu."}</div>
            : <div className="mt-5 space-y-3">
              {contributorRequests.map((request) => {
                const busy = busyId === "contributor:" + request.id;
                const joined = request.joined_at
                  ? new Date(request.joined_at).toLocaleDateString(isEn ? "en-GB" : "id-ID", { day: "numeric", month: "short", year: "numeric" })
                  : "—";
                const requested = request.contributor_requested_at
                  ? new Date(request.contributor_requested_at).toLocaleString(isEn ? "en-GB" : "id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
                  : "—";
                return <article key={request.id} className="rounded-2xl border border-[#E6EAEF] bg-white p-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
                  <div className="flex min-h-[70px] items-start gap-3">
                    <UserAvatar
                      src={request.avatar_url}
                      alt={request.username || "User avatar"}
                      variant="round"
                      className="h-[70px] w-[70px] shrink-0 rounded-[14px] border border-[#E6EAEF] object-cover"
                      fallbackClassName="flex h-[70px] w-[70px] shrink-0 items-center justify-center rounded-[14px] border border-[#E6EAEF] bg-[#F3F5F7] text-[#37BD6B]"
                      iconClassName="h-8 w-8"
                    />
                    <div className="min-w-0 flex-1 pt-0.5">
                      <h2 className="truncate text-[14px] font-bold leading-[18px] text-[#1C1C1E]">{request.username || "Username"}</h2>
                      <p className="mt-1 truncate text-xs leading-4 text-[#768190]">{request.email || "—"}</p>
                      <p className="mt-0.5 truncate text-xs leading-4 text-[#768190]">{isEn ? "Joined " : "Bergabung "}{joined}</p>
                      <p className="mt-1.5 truncate text-[11px] leading-3.5 text-[#768190]">{isEn ? "Requested " : "Diajukan "}{requested}</p>
                    </div>
                  </div>
                  <div className="mt-3.5">{actionButtons(busy, () => void reviewContributor(request.id, "rejected"), () => void reviewContributor(request.id, "approved"))}</div>
                </article>;
              })}
            </div>}
        </main>
      </div>
    </AppShell>
  );
}
