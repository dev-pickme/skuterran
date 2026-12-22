"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { TripActivityCard } from "@/components/trips/TripActivityCard";
import { ConfirmDeleteDialog } from "@/components/ui/ConfirmDeleteDialog";
import { ShareRouteModal } from "@/components/trips/ShareRouteModal";
import { useTripFeed } from "@/hooks/useTripFeed";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useSkuterranAdmin } from "@/hooks/useSkuterranAdmin";
import { useToast } from "@/components/ui/Toast";
import { formatDistance } from "@/lib/geo";
import { deleteTripAsAdmin } from "@/lib/admin";
import type { Trip } from "@/types/database";

const PAGE_SIZE = 10;

export default function HistoryPage() {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const { trips, loading, fetchError } = useTripFeed(isEn);
  const { isAdmin } = useSkuterranAdmin();
  const { showToast } = useToast();
  const [deletedTripIds, setDeletedTripIds] = useState<Set<string>>(() => new Set());
  const [tab, setTab] = useState<"history" | "ongoing">("history");
  const [page, setPage] = useState(1);
  const [shareTrip, setShareTrip] = useState<Trip | null>(null);
  const [pendingDeleteTripId, setPendingDeleteTripId] = useState<string | null>(null);
  const filteredHistory = useMemo(() => {
    return trips.filter((t) => !deletedTripIds.has(t.id) && (tab === "history" ? t.status === "completed" && !t.isDraft : t.status !== "completed" || t.isDraft));
  }, [deletedTripIds, trips, tab]);

  const deleteTrip = async (tripId: string) => {
    try {
      await deleteTripAsAdmin(tripId);
      setDeletedTripIds((current) => new Set(current).add(tripId));
      setPendingDeleteTripId(null);
      showToast(isEn ? "Trip deleted." : "Perjalanan dihapus.", "success");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not delete trip.", "error");
    }
  };

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));
  useEffect(() => { setPage((current) => Math.min(current, totalPages)); }, [totalPages]);
  const paginatedHistory = filteredHistory.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  return (
    <AppShell fullBleed>
      <div className="page-container pt-[calc(env(safe-area-inset-top)+24px)] pb-[calc(env(safe-area-inset-bottom)+8rem)]">
        <div className="mb-6 flex h-12 items-center">
          <h1 className="page-title text-[#FEFFFF]">
            Activity
          </h1>
        </div>

        {fetchError && (
          <div className="mb-4 rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {fetchError}
          </div>
        )}

        <section>
          <div className="grid w-full grid-cols-2 rounded-xl bg-[#14181E] p-1.5">
            {(["history", "ongoing"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => { setTab(value); setPage(1); }}
                aria-pressed={tab === value}
                className={`h-8 rounded-lg px-4 text-xs font-bold transition-colors ${
                  tab === value
                    ? "bg-[#B6FF29] text-[#0B0D10]"
                    : "text-[#929AA5] hover:text-[#F5F7FA]"
                }`}
              >
                {value === "history" ? "History" : "Ongoing"}
              </button>
            ))}
          </div>

          <div className="mt-6">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[70px] animate-pulse rounded-xl border border-[#282E38] bg-[#14181E]"
                />
              ))}
            </div>
          ) : paginatedHistory.length === 0 ? (
            <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-6 text-center text-sm text-[#929AA5]">
              {isEn
                ? "No trips yet."
                : "Belum ada perjalanan."}
            </div>
          ) : (
            <div className="space-y-3">
              {paginatedHistory.map((trip, index) => {
                const d = formatDistance(
                  trip.total_distance_m,
                  settings.distance_unit
                );
                const date = new Date(trip.start_time);
                const dateKey = date.toDateString();
                const today = new Date();
                const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
                const dateLabel = dateKey === today.toDateString() ? (isEn ? "Today" : "Hari Ini") : dateKey === yesterday.toDateString() ? (isEn ? "Yesterday" : "Kemarin") : date.toLocaleDateString(isEn ? "en-GB" : "id-ID", { day: "numeric", month: "short", year: "numeric" });
                const showDate = index === 0 || new Date(paginatedHistory[index - 1].start_time).toDateString() !== dateKey;
                return (
                  <React.Fragment key={trip.id}>
                  {showDate && <h2 className={`${index ? "pt-1" : ""} pb-0 text-xs font-bold text-[#8C939E]`}>{dateLabel}</h2>}
                  <TripActivityCard
                    key={trip.id}
                    href={`/home/${trip.id}?from=activity`}
                    title={trip.trip_type === "route" ? "Route" : "Free Drive"}
                    isDraft={trip.isDraft}
                    distance={`${d.value} ${d.unitLabel}`}
                    shareLabel={isEn ? "Share trip" : "Bagikan perjalanan"}
                    onShare={() => setShareTrip(trip)}
                    onDelete={isAdmin && !trip.isDraft ? () => setPendingDeleteTripId(trip.id) : undefined}
                    deleteLabel={isEn ? "Delete trip" : "Hapus perjalanan"}
                  />
                  </React.Fragment>
                );
              })}

              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-xl border border-[#282E38] bg-[#15191F] px-3.5 py-2 text-xs font-medium text-[#F5F7FA] disabled:opacity-40"
                  >
                    {isEn ? "Previous" : "Sebelumnya"}
                  </button>
                  <span className="text-xs text-[#929AA5]">
                    {page} / {totalPages}
                  </span>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-xl border border-[#282E38] bg-[#15191F] px-3.5 py-2 text-xs font-medium text-[#F5F7FA] disabled:opacity-40"
                  >
                    {isEn ? "Next" : "Berikutnya"}
                  </button>
                </div>
              )}
            </div>
          )}
          </div>
        </section>
      </div>

      {shareTrip && (
        <ShareRouteModal trip={shareTrip} onClose={() => setShareTrip(null)} />
      )}
      <ConfirmDeleteDialog
        open={Boolean(pendingDeleteTripId)}
        title={isEn ? "Delete trip?" : "Hapus perjalanan?"}
        message={isEn ? "This trip will be permanently deleted." : "Perjalanan ini akan dihapus permanen."}
        cancelLabel={isEn ? "Cancel" : "Batal"}
        confirmLabel={isEn ? "Delete" : "Hapus"}
        onCancel={() => setPendingDeleteTripId(null)}
        onConfirm={() => { if (pendingDeleteTripId) void deleteTrip(pendingDeleteTripId); }}
      />
    </AppShell>
  );
}
