"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Loader2, MapPin, UserRound, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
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
    <div className="grid grid-cols-2 gap-2">
      <button type="button" disabled={busy} onClick={onReject} className="flex h-[42px] items-center justify-center gap-2 rounded-[14px] border border-[#FF625D] bg-white text-sm font-bold text-[#FF625D] disabled:opacity-50">
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <X className="h-6 w-6" strokeWidth={2.5} />}
        {rejectText}
      </button>
      <button type="button" disabled={busy} onClick={onApprove} className="flex h-[42px] items-center justify-center gap-2 rounded-[14px] bg-[#37BD6B] text-sm font-bold text-white disabled:opacity-50">
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-6 w-6" strokeWidth={2.5} />}
        {approveText}
      </button>
    </div>
  );

  if (adminLoading) {
    return <AppShell fullBleed hideNav><div className="flex min-h-dvh items-center justify-center bg-[#F3F5F7]"><Loader2 className="h-6 w-6 animate-spin text-[#37BD6B]" /></div></AppShell>;
  }
  if (!isAdmin) {
    return <AppShell fullBleed hideNav><div className="min-h-dvh bg-[#F3F5F7]"><header className="page-header-surface-fullbleed mx-auto w-full max-w-[402px] gap-5"><Link href="/home" aria-label={isEn ? "Back to Home" : "Kembali ke Home"} className="flex h-10 w-10 items-center justify-center"><ArrowLeft className="h-7 w-7 text-[#1C1C1E]" /></Link><h1 className="text-xl font-bold text-[#1C1C1E]">Approval</h1></header><p className="px-6 pt-8 text-sm text-[#768190]">{isEn ? "Admin access is required." : "Halaman ini hanya untuk admin."}</p></div></AppShell>;
  }

  return (
    <AppShell fullBleed hideNav>
      <div className="min-h-dvh bg-[#F3F5F7] pb-[max(16px,calc(env(safe-area-inset-bottom)+6px))]">
        <header className="page-header-surface-fullbleed mx-auto w-full max-w-[402px] gap-5">
          <Link href="/home" aria-label={isEn ? "Back to Home" : "Kembali ke Home"} className="flex h-10 w-8 shrink-0 items-center justify-start">
            <ArrowLeft className="h-8 w-8 text-[#1C1C1E]" strokeWidth={2.5} />
          </Link>
          <h1 className="text-xl font-bold leading-none text-[#1C1C1E]">Approval</h1>
        </header>
        <main className="mx-auto w-full max-w-[402px] px-6 pt-6">
          <div role="tablist" aria-label={isEn ? "Approval type" : "Jenis persetujuan"} className="grid h-11 grid-cols-2 rounded-[14px] bg-white p-1.5">
            <button role="tab" aria-selected={activeTab === "parking"} type="button" onClick={() => setActiveTab("parking")} className={"flex items-center justify-center gap-2 rounded-[10px] text-sm font-bold transition-colors " + (activeTab === "parking" ? "bg-[#37BD6B] text-white" : "text-[#929AA5]")}>
              {isEn ? "Parking Spot" : "Parkiran"}
              <span aria-label={spots.length + (isEn ? " pending" : " menunggu")} className={"min-w-5 rounded-full px-1.5 py-0.5 text-[10px] leading-none " + (activeTab === "parking" ? "bg-white/20 text-white" : "bg-[#F3F5F7] text-[#768190]")}>{spots.length}</span>
            </button>
            <button role="tab" aria-selected={activeTab === "contributors"} type="button" onClick={() => setActiveTab("contributors")} className={"flex items-center justify-center gap-2 rounded-[10px] text-sm font-bold transition-colors " + (activeTab === "contributors" ? "bg-[#37BD6B] text-white" : "text-[#929AA5]")}>
              Contributor
              <span aria-label={contributorRequests.length + (isEn ? " pending" : " menunggu")} className={"min-w-5 rounded-full px-1.5 py-0.5 text-[10px] leading-none " + (activeTab === "contributors" ? "bg-white/20 text-white" : "bg-[#F3F5F7] text-[#768190]")}>{contributorRequests.length}</span>
            </button>
          </div>
          {loading ? (
            <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-[#37BD6B]" /></div>
          ) : activeTab === "parking" ? (
            spots.length === 0
              ? <div className="mt-6 rounded-[20px] bg-white px-4 py-8 text-center text-sm text-[#929AA5]">{isEn ? "No parking spot approvals waiting." : "Tidak ada parkiran yang menunggu persetujuan."}</div>
              : <div className="mt-6 space-y-3">
                {spots.map((spot) => {
                  const first = spot.address.split(",")[0]?.trim() || (isEn ? "Parking spot" : "Lokasi parkir");
                  const streetless = first.replace(/^Jl\.?\s*/i, "").replace(/\s+no\.?\s*\d+.*$/i, "");
                  const title = spot.name?.trim() || ("Rute " + streetless + " Parking Spot");
                  const busy = busyId === spot.id;
                  return <article key={spot.id} className="rounded-[20px] bg-white p-3 shadow-[0_5px_12px_rgba(25,35,45,0.04)]">
                    <div className="flex min-h-[70px] items-start gap-3">
                      {spot.photos?.[0]
                        ? <img src={spot.photos[0]} alt="" className="h-[70px] w-[70px] shrink-0 rounded-[14px] object-cover" />
                        : <span className="flex h-[70px] w-[70px] shrink-0 items-center justify-center rounded-[14px] bg-[#F3F5F7]"><MapPin className="h-6 w-6 text-[#929AA5]" /></span>}
                      <div className="min-w-0 flex-1 pt-0.5">
                        <h2 className="line-clamp-2 text-[14px] font-bold leading-[18px] text-[#1C1C1E]">{title}</h2>
                        <p className="mt-1 truncate text-xs leading-4 text-[#929AA5]">{spot.address}</p>
                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {spot.charger_available && <span className="rounded-full border border-[#37BD6B] bg-[#37BD6B]/15 px-2 py-1 text-[10px] leading-none text-[#37BD6B]">Charger</span>}
                          <span className="rounded-full border border-[#37BD6B] bg-[#37BD6B]/15 px-2 py-1 text-[10px] leading-none text-[#37BD6B]">{spot.location_type === "indoor" ? "Indoor" : "Outdoor"}</span>
                          {spot.location_type === "outdoor" && spot.has_canopy && <span className="rounded-full border border-[#37BD6B] bg-[#37BD6B]/15 px-2 py-1 text-[10px] leading-none text-[#37BD6B]">{isEn ? "Has Canopy" : "Ada Kanopi"}</span>}
                          {spot.free_parking && <span className="rounded-full border border-[#37BD6B] bg-[#37BD6B]/15 px-2 py-1 text-[10px] leading-none text-[#37BD6B]">Free</span>}
                        </div>
                        <p className="mt-2 text-[10px] leading-3 text-[#929AA5]">{isEn ? "Submitted " : "Diajukan "}{new Date(spot.created_at).toLocaleString(isEn ? "en-GB" : "id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                      </div>
                    </div>
                    <div className="mt-[18px]">{actionButtons(busy, () => void reviewSpot(spot.id, "rejected"), () => void reviewSpot(spot.id, "approved"))}</div>
                  </article>;
                })}
              </div>
          ) : contributorRequests.length === 0
            ? <div className="mt-6 rounded-[20px] bg-white px-4 py-8 text-center text-sm text-[#929AA5]">{isEn ? "No contributor requests waiting." : "Tidak ada permintaan contributor yang menunggu."}</div>
            : <div className="mt-6 space-y-3">
              {contributorRequests.map((request) => {
                const busy = busyId === "contributor:" + request.id;
                const joined = request.joined_at
                  ? new Date(request.joined_at).toLocaleDateString(isEn ? "en-GB" : "id-ID", { day: "numeric", month: "short", year: "numeric" })
                  : "—";
                const requested = request.contributor_requested_at
                  ? new Date(request.contributor_requested_at).toLocaleString(isEn ? "en-GB" : "id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
                  : "—";
                return <article key={request.id} className="rounded-[20px] bg-white p-3 shadow-[0_5px_12px_rgba(25,35,45,0.04)]">
                  <div className="flex min-h-[70px] items-start gap-3">
                    {request.avatar_url
                      ? <img src={request.avatar_url} alt="" className="h-[70px] w-[70px] shrink-0 rounded-[14px] border border-[#E0E5E9] object-cover" />
                      : <span className="flex h-[70px] w-[70px] shrink-0 items-center justify-center rounded-[14px] border border-[#E0E5E9] bg-white"><UserRound className="h-9 w-9 text-[#37BD6B]" /></span>}
                    <div className="min-w-0 flex-1 pt-0.5">
                      <h2 className="truncate text-[14px] font-bold leading-[18px] text-[#1C1C1E]">{request.username || "Username"}</h2>
                      <p className="mt-1 truncate text-xs leading-4 text-[#929AA5]">{request.email || "—"}</p>
                      <p className="mt-1 truncate text-xs leading-4 text-[#929AA5]">{isEn ? "joined " : "bergabung "}{joined}</p>
                      <p className="mt-2 truncate text-[10px] leading-3 text-[#929AA5]">{isEn ? "requested " : "diajukan "}{requested}</p>
                    </div>
                  </div>
                  <div className="mt-[18px]">{actionButtons(busy, () => void reviewContributor(request.id, "rejected"), () => void reviewContributor(request.id, "approved"))}</div>
                </article>;
              })}
            </div>}
        </main>
      </div>
    </AppShell>
  );
}
