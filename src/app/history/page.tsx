"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Route as RouteIcon } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { TripActivityCard } from "@/components/trips/TripActivityCard";
import { ConfirmDeleteDialog } from "@/components/ui/ConfirmDeleteDialog";
import { ShareRouteModal } from "@/components/trips/ShareRouteModal";
import { useTripFeed } from "@/hooks/useTripFeed";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { formatDistance } from "@/lib/geo";
import { deleteOwnTrip } from "@/lib/admin";
import type { Trip } from "@/types/database";

const PAGE_SIZE = 10;

export default function HistoryPage() {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const { trips, loading, fetchError } = useTripFeed(isEn);
  const { showToast } = useToast();
  const [deletedTripIds, setDeletedTripIds] = useState<Set<string>>(() => new Set());
  const [tab, setTab] = useState<"history" | "ongoing">("history");
  const [page, setPage] = useState(1);
  const [shareTrip, setShareTrip] = useState<Trip | null>(null);
  const [pendingDeleteTripId, setPendingDeleteTripId] = useState<string | null>(null);

  const ongoingCount = useMemo(
    () =>
      trips.filter(
        (t) => !deletedTripIds.has(t.id) && (t.status !== "completed" || t.isDraft)
      ).length,
    [deletedTripIds, trips]
  );

  const filteredHistory = useMemo(
    () =>
      trips.filter(
        (t) =>
          !deletedTripIds.has(t.id) &&
          (tab === "history"
            ? t.status === "completed" && !t.isDraft
            : t.status !== "completed" || t.isDraft)
      ),
    [deletedTripIds, trips, tab]
  );

  const deleteTrip = async (tripId: string) => {
    try {
      await deleteOwnTrip(tripId);
      setDeletedTripIds((current) => new Set(current).add(tripId));
      setPendingDeleteTripId(null);
      showToast(isEn ? "Trip deleted." : "Perjalanan dihapus.", "success");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not delete trip.",
        "error"
      );
    }
  };

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));
  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  const paginatedHistory = filteredHistory.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  return (
    <AppShell fullBleed>
      <div className="page-container pt-[calc(env(safe-area-inset-top)+24px)] pb-[calc(max(14px,env(safe-area-inset-bottom))+84px)]">
        <header className="page-header-surface mb-5 flex items-center justify-between gap-3">
          <h1 className="page-title tracking-tight text-[#1C1C1E]">
            {isEn ? "Activity" : "Aktivitas"}
          </h1>
        </header>

        {fetchError && (
          <div className="mb-4 rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {fetchError}
          </div>
        )}

        <section className="space-y-5">
          <SegmentedTabs
            ariaLabel={isEn ? "Activity filter" : "Filter aktivitas"}
            value={tab}
            onChange={(next) => {
              setTab(next);
              setPage(1);
            }}
            items={[
              { id: "history", label: isEn ? "History" : "Riwayat" },
              {
                id: "ongoing",
                label: isEn ? "Ongoing" : "Berlangsung",
                badge: ongoingCount > 0 ? ongoingCount : undefined,
              },
            ]}
          />

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[74px] animate-pulse rounded-2xl border border-[#E6EAEF] bg-white"
                />
              ))}
            </div>
          ) : paginatedHistory.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E6EAEF] bg-white p-8 text-center shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F3F5F7] text-[#37BD6B]">
                <RouteIcon className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-bold text-[#1C1C1E]">
                {tab === "history"
                  ? isEn
                    ? "No completed rides yet"
                    : "Belum ada riwayat perjalanan"
                  : isEn
                    ? "No active rides"
                    : "Tidak ada perjalanan berlangsung"}
              </p>
              <p className="mt-1 text-xs leading-5 text-[#768190]">
                {tab === "history"
                  ? isEn
                    ? "Start riding from Tracking to record your first trip."
                    : "Mulai berkendara dari menu Tracking untuk merekam perjalanan."
                  : isEn
                    ? "Paused or unfinished rides will appear here."
                    : "Perjalanan yang sedang berlangsung atau dijeda akan tampil di sini."}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {paginatedHistory.map((trip, index) => {
                const d = formatDistance(trip.total_distance_m, settings.distance_unit);
                const date = new Date(trip.start_time);
                const dateKey = date.toDateString();
                const today = new Date();
                const yesterday = new Date(today);
                yesterday.setDate(today.getDate() - 1);
                const dateLabel =
                  dateKey === today.toDateString()
                    ? isEn
                      ? "Today"
                      : "Hari Ini"
                    : dateKey === yesterday.toDateString()
                      ? isEn
                        ? "Yesterday"
                        : "Kemarin"
                      : date.toLocaleDateString(isEn ? "en-GB" : "id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        });
                const showDate =
                  index === 0 ||
                  new Date(paginatedHistory[index - 1].start_time).toDateString() !== dateKey;

                return (
                  <React.Fragment key={trip.id}>
                    {showDate && (
                      <h2 className={`section-title text-[#768190] ${index ? "pt-3" : "pt-0.5"}`}>
                        {dateLabel}
                      </h2>
                    )}
                    <TripActivityCard
                      href={`/home/${trip.id}?from=activity`}
                      title={
                        trip.trip_type === "route"
                          ? trip.destination_name || "Route"
                          : "Free Drive"
                      }
                      isDraft={trip.isDraft}
                      distance={`${d.value} ${d.unitLabel}`}
                      shareLabel={isEn ? "Share trip" : "Bagikan perjalanan"}
                      onShare={() => setShareTrip(trip)}
                      onDelete={!trip.isDraft ? () => setPendingDeleteTripId(trip.id) : undefined}
                      swipeToDelete={!trip.isDraft}
                      deleteLabel={isEn ? "Delete trip" : "Hapus perjalanan"}
                    />
                  </React.Fragment>
                );
              })}

              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-3">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-xl border border-[#E6EAEF] bg-white px-4 py-2 text-xs font-semibold text-[#1C1C1E] shadow-[0_2px_8px_rgba(28,28,30,0.03)] transition-colors hover:border-[#37BD6B]/50 disabled:opacity-40"
                  >
                    {isEn ? "Previous" : "Sebelumnya"}
                  </button>
                  <span className="text-xs font-semibold tabular-nums text-[#768190]">
                    {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-xl border border-[#E6EAEF] bg-white px-4 py-2 text-xs font-semibold text-[#1C1C1E] shadow-[0_2px_8px_rgba(28,28,30,0.03)] transition-colors hover:border-[#37BD6B]/50 disabled:opacity-40"
                  >
                    {isEn ? "Next" : "Berikutnya"}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {shareTrip && <ShareRouteModal trip={shareTrip} onClose={() => setShareTrip(null)} />}
      <ConfirmDeleteDialog
        open={Boolean(pendingDeleteTripId)}
        title={isEn ? "Delete trip?" : "Hapus perjalanan?"}
        message={isEn ? "This trip will be permanently deleted." : "Perjalanan ini akan dihapus permanen."}
        cancelLabel={isEn ? "Cancel" : "Batal"}
        confirmLabel={isEn ? "Delete" : "Hapus"}
        onCancel={() => setPendingDeleteTripId(null)}
        onConfirm={() => {
          if (pendingDeleteTripId) void deleteTrip(pendingDeleteTripId);
        }}
      />
    </AppShell>
  );
}
