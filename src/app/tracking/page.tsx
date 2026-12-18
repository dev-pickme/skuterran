"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Navigation,
  Search,
  Play,
  Pause,
  Square,
  AlertTriangle,
  Wifi,
  MapPin,
  Check,
  X,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useGpsTracker, type GpsSignalStatus } from "@/hooks/useGpsTracker";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import {
  distanceToRouteMeters,
  formatDistance,
  formatDuration,
  formatEtaTime,
  formatSpeed,
  haversineDistanceMeters,
} from "@/lib/geo";
import { fetchRoute, searchDestination } from "@/lib/map-providers";
import type {
  NominatimPlace,
  OSRMRoute,
  Trip,
  TripType,
} from "@/types/database";

const LiveTrackingMap = dynamic(
  () => import("@/components/map/LiveTrackingMap"),
  {
    ssr: false,
    loading: () => (
      <div className="h-full w-full animate-pulse bg-[#0B0D10]" />
    ),
  }
);

function GpsStatusPill({
  status,
  accuracyM,
}: {
  status: GpsSignalStatus;
  accuracyM?: number;
}) {
  const map: Record<GpsSignalStatus, { label: string; cls: string }> = {
    idle: {
      label: "GPS Siap",
      cls: "border-[#282E38] bg-[#15191F]/90 text-[#929AA5]",
    },
    acquiring: {
      label: "Mencari GPS...",
      cls: "border-amber-400/40 bg-amber-400/15 text-amber-300",
    },
    active: {
      label: `GPS Aktif${accuracyM ? ` (±${Math.round(accuracyM)}m)` : ""}`,
      cls: "border-[#B8F36B]/40 bg-[#B8F36B]/15 text-[#B8F36B]",
    },
    weak: {
      label: `Sinyal Lemah${accuracyM ? ` (±${Math.round(accuracyM)}m)` : ""}`,
      cls: "border-amber-400/40 bg-amber-400/15 text-amber-300",
    },
    lost: {
      label: "Sinyal GPS Hilang",
      cls: "border-[#F06464]/40 bg-[#F06464]/15 text-[#F06464]",
    },
    denied: {
      label: "Izin GPS Ditolak",
      cls: "border-[#F06464]/40 bg-[#F06464]/15 text-[#F06464]",
    },
    unsupported: {
      label: "GPS Tidak Didukung",
      cls: "border-[#F06464]/40 bg-[#F06464]/15 text-[#F06464]",
    },
  };
  const info = map[status];
  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium backdrop-blur-md ${info.cls}`}
    >
      <Wifi className="h-3.5 w-3.5" />
      <span>{info.label}</span>
    </div>
  );
}

export default function TrackingPage() {
  const { settings } = useUserSettings();
  const { showToast } = useToast();

  const tracker = useGpsTracker({
    accuracyPreference: settings.gps_accuracy_preference,
    keepScreenActive: settings.keep_screen_active,
    autoSave: settings.auto_save_trip,
  });

  const [mode, setMode] = useState<TripType>("free_drive");
  const [followUser, setFollowUser] = useState(true);

  // Route mode state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<NominatimPlace | null>(
    null
  );
  const [confirmedDest, setConfirmedDest] = useState<{
    lat: number;
    lon: number;
    name: string;
  } | null>(null);
  const [plannedRoute, setPlannedRoute] = useState<OSRMRoute | null>(null);
  const [routingLoading, setRoutingLoading] = useState(false);
  const lastRerouteAtRef = useRef<number>(0);

  // Modals
  const [showStopConfirm, setShowStopConfirm] = useState(false);
  const [completedSummary, setCompletedSummary] = useState<Trip | null>(null);

  // Start GPS preview on mount
  useEffect(() => {
    tracker.startLocationPreview();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Search destination via Nominatim
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const results = await searchDestination(searchQuery);
      setSearchResults(results);
      if (results.length === 0) {
        showToast("Lokasi tidak ditemukan.", "info");
      }
    } catch {
      showToast("Gagal mencari lokasi. Coba lagi.", "error");
    } finally {
      setSearching(false);
    }
  };

  const calculateRouteTo = useCallback(
    async (destLat: number, destLon: number, destName: string) => {
      if (!tracker.currentPosition) {
        showToast(
          "Menunggu posisi GPS saat ini untuk menghitung rute.",
          "info"
        );
        return;
      }
      setRoutingLoading(true);
      try {
        const route = await fetchRoute(
          tracker.currentPosition.lat,
          tracker.currentPosition.lon,
          destLat,
          destLon
        );
        setPlannedRoute(route);
        setConfirmedDest({ lat: destLat, lon: destLon, name: destName });
        setFollowUser(false);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Gagal menghitung rute OSRM.",
          "error"
        );
      } finally {
        setRoutingLoading(false);
      }
    },
    [tracker.currentPosition, showToast]
  );

  const handleConfirmLocation = async () => {
    if (!selectedPlace) return;
    const lat = parseFloat(selectedPlace.lat);
    const lon = parseFloat(selectedPlace.lon);
    const shortName = selectedPlace.display_name.split(",")[0];
    setSearchResults([]);
    await calculateRouteTo(lat, lon, shortName);
  };

  // Automatic off-route recalculation (> 55m off planned route)
  useEffect(() => {
    if (
      tracker.status !== "active" ||
      tracker.tripType !== "route" ||
      !confirmedDest ||
      !plannedRoute ||
      !tracker.currentPosition
    ) {
      return;
    }

    const now = Date.now();
    if (now - lastRerouteAtRef.current < 15000) return;

    const offRouteDist = distanceToRouteMeters(
      tracker.currentPosition.lat,
      tracker.currentPosition.lon,
      plannedRoute.coordinates
    );

    if (offRouteDist > 55) {
      lastRerouteAtRef.current = now;
      showToast("Keluar jalur — menghitung ulang rute...", "info");
      void calculateRouteTo(
        confirmedDest.lat,
        confirmedDest.lon,
        confirmedDest.name
      );
    }
  }, [
    tracker.status,
    tracker.tripType,
    tracker.currentPosition,
    confirmedDest,
    plannedRoute,
    calculateRouteTo,
    showToast,
  ]);

  // Remaining distance & ETA for Route mode
  const remainingMetrics = useMemo(() => {
    if (!confirmedDest || !tracker.currentPosition) {
      return {
        remainingM: plannedRoute?.distanceMeters ?? 0,
        remainingS: plannedRoute?.durationSeconds ?? 0,
      };
    }
    const straightM = haversineDistanceMeters(
      tracker.currentPosition.lat,
      tracker.currentPosition.lon,
      confirmedDest.lat,
      confirmedDest.lon
    );
    const remainingM = Math.max(
      straightM,
      (plannedRoute?.distanceMeters ?? straightM) - tracker.totalDistanceM
    );
    const speedMs =
      tracker.averageSpeedKmh > 2
        ? tracker.averageSpeedKmh / 3.6
        : 15 / 3.6;
    const remainingS = remainingM / speedMs;
    return { remainingM, remainingS };
  }, [
    confirmedDest,
    tracker.currentPosition,
    tracker.totalDistanceM,
    tracker.averageSpeedKmh,
    plannedRoute,
  ]);

  const handleStart = async () => {
    if (mode === "route" && !confirmedDest) {
      showToast("Pilih dan konfirmasi lokasi tujuan terlebih dahulu.", "info");
      return;
    }
    setFollowUser(true);
    await tracker.startTracking(
      mode,
      mode === "route" ? confirmedDest?.name : null
    );
  };

  const handleConfirmStop = async () => {
    setShowStopConfirm(false);
    const result = await tracker.stopTracking();
    if (result.trip) {
      setCompletedSummary(result.trip);
    }
    if (result.savedToCloud) {
      showToast("Perjalanan berhasil disimpan ke database!", "success");
    } else {
      showToast(
        `Perjalanan belum tersimpan ke database: ${
          result.errorMessage || "Periksa koneksi & migrasi Supabase."
        }`,
        "error"
      );
    }
  };

  const distFmt = formatDistance(
    tracker.totalDistanceM,
    settings.distance_unit
  );
  const currSpeedFmt = formatSpeed(
    tracker.currentSpeedKmh,
    settings.speed_unit
  );
  const avgSpeedFmt = formatSpeed(
    tracker.averageSpeedKmh,
    settings.speed_unit
  );
  const maxSpeedFmt = formatSpeed(tracker.maxSpeedKmh, settings.speed_unit);

  const isTracking =
    tracker.status === "active" || tracker.status === "paused";

  return (
    <AppShell fullBleed>
      <div className="relative h-[calc(100vh-5rem)] md:h-screen w-full overflow-hidden">
        {/* Interactive Fullscreen Map */}
        <LiveTrackingMap
          currentPosition={tracker.currentPosition}
          destination={mode === "route" ? confirmedDest : null}
          plannedRouteCoords={
            mode === "route" && plannedRoute ? plannedRoute.coordinates : []
          }
          recordedPoints={tracker.points}
          followUser={followUser}
          onUserPan={() => setFollowUser(false)}
          onRecenter={() => setFollowUser(true)}
        />

        {/* Top Bar: GPS Status + Mode Switcher / Turn Instruction */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex flex-col gap-2 p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="pointer-events-auto">
              <GpsStatusPill
                status={tracker.gpsStatus}
                accuracyM={tracker.currentPosition?.accuracyM}
              />
            </div>

            {!isTracking && (
              <div className="pointer-events-auto flex rounded-xl border border-[#282E38] bg-[#15191F]/90 p-1 backdrop-blur-md">
                <button
                  onClick={() => setMode("free_drive")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    mode === "free_drive"
                      ? "bg-[#B8F36B] text-[#0B0D10]"
                      : "text-[#929AA5] hover:text-[#F5F7FA]"
                  }`}
                >
                  Free Drive
                </button>
                <button
                  onClick={() => setMode("route")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    mode === "route"
                      ? "bg-[#B8F36B] text-[#0B0D10]"
                      : "text-[#929AA5] hover:text-[#F5F7FA]"
                  }`}
                >
                  Route
                </button>
              </div>
            )}
          </div>

          {/* Background Warning */}
          {tracker.isBackgroundWarning && (
            <div className="pointer-events-auto flex items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-[#15191F]/95 px-3.5 py-2.5 text-xs text-amber-200 shadow-lg backdrop-blur-md">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  Tracking GPS browser dapat terhenti jika layar dikunci atau
                  tab berada di background.
                </span>
              </div>
              <button
                onClick={tracker.dismissBackgroundWarning}
                className="text-[#929AA5] hover:text-[#F5F7FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* GPS Error */}
          {tracker.gpsError && (
            <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-[#F06464]/40 bg-[#15191F]/95 px-3.5 py-2.5 text-xs text-[#F06464] shadow-lg backdrop-blur-md">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{tracker.gpsError}</span>
            </div>
          )}

          {/* Recoverable Interrupted Session */}
          {!isTracking && tracker.recoverableTrip && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B8F36B]/40 bg-[#15191F]/95 px-4 py-3 text-xs shadow-xl backdrop-blur-md">
              <div>
                <p className="font-semibold text-[#F5F7FA]">
                  Sesi perjalanan sebelumnya ditemukan
                </p>
                <p className="text-[#929AA5]">
                  {
                    formatDistance(
                      tracker.recoverableTrip.totalDistanceM,
                      settings.distance_unit
                    ).value
                  }{" "}
                  {
                    formatDistance(
                      tracker.recoverableTrip.totalDistanceM,
                      settings.distance_unit
                    ).unitLabel
                  }{" "}
                  •{" "}
                  {formatDuration(
                    tracker.recoverableTrip.activeDurationSeconds
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={tracker.discardRecoverableSession}
                  className="rounded-lg border border-[#282E38] px-3 py-1.5 text-[#929AA5] hover:text-[#F5F7FA]"
                >
                  Buang
                </button>
                <button
                  onClick={tracker.recoverSession}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#B8F36B] px-3 py-1.5 font-semibold text-[#0B0D10]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Lanjutkan</span>
                </button>
              </div>
            </div>
          )}

          {/* Route Search Bar (Idle + Route Mode) */}
          {!isTracking && mode === "route" && (
            <div className="pointer-events-auto mx-auto w-full max-w-lg space-y-2">
              <form onSubmit={handleSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#929AA5]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari tujuan (contoh: Stasiun Gambir)..."
                    className="w-full rounded-xl border border-[#282E38] bg-[#15191F]/95 py-2.5 pl-10 pr-4 text-sm text-[#F5F7FA] placeholder-[#929AA5] shadow-lg backdrop-blur-md focus:border-[#B8F36B] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching}
                  className="rounded-xl border border-[#282E38] bg-[#1C222B]/95 px-4 text-xs font-semibold text-[#F5F7FA] hover:border-[#B8F36B]"
                >
                  {searching ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Cari"
                  )}
                </button>
              </form>

              {searchResults.length > 0 && (
                <div className="max-h-52 overflow-y-auto rounded-xl border border-[#282E38] bg-[#15191F]/95 p-1.5 shadow-2xl backdrop-blur-md">
                  {searchResults.map((place) => {
                    const isSelected =
                      selectedPlace?.place_id === place.place_id;
                    return (
                      <button
                        key={place.place_id}
                        type="button"
                        onClick={() => setSelectedPlace(place)}
                        className={`flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                          isSelected
                            ? "bg-[#B8F36B]/15 text-[#B8F36B]"
                            : "text-[#F5F7FA] hover:bg-[#1C222B]"
                        }`}
                      >
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="line-clamp-2">
                          {place.display_name}
                        </span>
                      </button>
                    );
                  })}
                  {selectedPlace && (
                    <button
                      type="button"
                      onClick={handleConfirmLocation}
                      disabled={routingLoading}
                      className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-lg bg-[#B8F36B] py-2 text-xs font-semibold text-[#0B0D10]"
                    >
                      {routingLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      <span>Confirm Location</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Turn-by-turn banner during active Route driving */}
          {isTracking &&
            tracker.tripType === "route" &&
            plannedRoute?.steps[0] && (
              <div className="pointer-events-auto mx-auto flex w-full max-w-lg items-center gap-3 rounded-xl border border-[#282E38] bg-[#15191F]/95 px-4 py-2.5 text-sm shadow-lg backdrop-blur-md">
                <Navigation className="h-4 w-4 shrink-0 text-[#B8F36B]" />
                <span className="truncate font-medium text-[#F5F7FA]">
                  {plannedRoute.steps[0].instruction}
                </span>
              </div>
            )}
        </div>

        {/* Bottom Control Panel */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[500] p-3 sm:p-5">
          <div className="pointer-events-auto mx-auto w-full max-w-xl rounded-2xl border border-[#282E38] bg-[#15191F]/95 p-4 sm:p-5 shadow-2xl backdrop-blur-md">
            {!isTracking ? (
              <div className="space-y-4">
                {mode === "route" && confirmedDest && plannedRoute ? (
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#282E38] bg-[#0B0D10] p-3 text-center">
                    <div>
                      <p className="text-[11px] text-[#929AA5]">Estimasi Jarak</p>
                      <p className="text-sm font-bold text-[#F5F7FA] tabular-nums">
                        {
                          formatDistance(
                            plannedRoute.distanceMeters,
                            settings.distance_unit
                          ).value
                        }{" "}
                        {
                          formatDistance(
                            plannedRoute.distanceMeters,
                            settings.distance_unit
                          ).unitLabel
                        }
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#929AA5]">Estimasi Waktu</p>
                      <p className="text-sm font-bold text-[#F5F7FA] tabular-nums">
                        {formatDuration(plannedRoute.durationSeconds)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#929AA5]">Tiba (ETA)</p>
                      <p className="text-sm font-bold text-[#B8F36B] tabular-nums">
                        {formatEtaTime(plannedRoute.durationSeconds)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-xs text-[#929AA5]">
                    <span>
                      {mode === "free_drive"
                        ? "Mode Free Drive — rekam perjalanan tanpa tujuan tetap."
                        : "Cari dan konfirmasi tujuan untuk melihat rute."}
                    </span>
                  </div>
                )}

                <button
                  onClick={handleStart}
                  disabled={mode === "route" && !confirmedDest}
                  className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#B8F36B] px-5 py-3.5 text-sm font-bold text-[#0B0D10] transition-colors hover:bg-[#A6E355] disabled:opacity-40"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>
                    {mode === "free_drive"
                      ? "Free Drive Now"
                      : "Start Driving"}
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Real-time Telemetry */}
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-[#0B0D10] p-2.5 border border-[#282E38]">
                    <p className="text-[11px] text-[#929AA5]">Jarak</p>
                    <p className="mt-0.5 text-lg font-bold tabular-nums text-[#B8F36B]">
                      {distFmt.value}{" "}
                      <span className="text-[11px]">{distFmt.unitLabel}</span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0B0D10] p-2.5 border border-[#282E38]">
                    <p className="text-[11px] text-[#929AA5]">Durasi</p>
                    <p className="mt-0.5 text-lg font-bold tabular-nums text-[#F5F7FA]">
                      {formatDuration(tracker.activeDurationSeconds)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0B0D10] p-2.5 border border-[#282E38]">
                    <p className="text-[11px] text-[#929AA5]">Kecepatan</p>
                    <p className="mt-0.5 text-lg font-bold tabular-nums text-[#F5F7FA]">
                      {currSpeedFmt.value}{" "}
                      <span className="text-[11px] text-[#929AA5]">
                        {currSpeedFmt.unitLabel}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Secondary Telemetry */}
                <div className="flex items-center justify-between px-1 text-xs text-[#929AA5]">
                  <span>
                    Avg:{" "}
                    <strong className="text-[#F5F7FA]">
                      {avgSpeedFmt.value} {avgSpeedFmt.unitLabel}
                    </strong>
                  </span>
                  {tracker.tripType === "route" ? (
                    <span>
                      Sisa:{" "}
                      <strong className="text-[#F5F7FA]">
                        {
                          formatDistance(
                            remainingMetrics.remainingM,
                            settings.distance_unit
                          ).value
                        }{" "}
                        {
                          formatDistance(
                            remainingMetrics.remainingM,
                            settings.distance_unit
                          ).unitLabel
                        }
                      </strong>{" "}
                      • ETA{" "}
                      <strong className="text-[#B8F36B]">
                        {formatEtaTime(remainingMetrics.remainingS)}
                      </strong>
                    </span>
                  ) : (
                    <span>
                      Max:{" "}
                      <strong className="text-[#F5F7FA]">
                        {maxSpeedFmt.value} {maxSpeedFmt.unitLabel}
                      </strong>
                    </span>
                  )}
                </div>

                {/* Controls */}
                <div className="grid grid-cols-2 gap-3">
                  {tracker.status === "active" ? (
                    <button
                      onClick={tracker.pauseTracking}
                      className="flex items-center justify-center gap-2 rounded-xl border border-[#282E38] bg-[#1C222B] py-3 text-sm font-semibold text-[#F5F7FA] hover:border-[#B8F36B]/50"
                    >
                      <Pause className="h-4 w-4" />
                      <span>Pause Driving</span>
                    </button>
                  ) : (
                    <button
                      onClick={tracker.resumeTracking}
                      className="flex items-center justify-center gap-2 rounded-xl bg-[#B8F36B] py-3 text-sm font-semibold text-[#0B0D10] hover:bg-[#A6E355]"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Resume Driving</span>
                    </button>
                  )}

                  <button
                    onClick={() => setShowStopConfirm(true)}
                    className="flex items-center justify-center gap-2 rounded-xl border border-[#F06464]/40 bg-[#F06464]/15 py-3 text-sm font-semibold text-[#F06464] hover:bg-[#F06464]/25"
                  >
                    <Square className="h-4 w-4 fill-current" />
                    <span>Stop Driving</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Stop Confirmation Modal */}
        {showStopConfirm && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-[#282E38] bg-[#15191F] p-6 space-y-4">
              <h3 className="text-lg font-bold text-[#F5F7FA]">
                Akhiri Perjalanan?
              </h3>
              <p className="text-sm text-[#929AA5]">
                Tracking GPS akan dihentikan dan data perjalanan akan disimpan ke
                riwayat Anda.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  onClick={() => setShowStopConfirm(false)}
                  className="rounded-xl border border-[#282E38] bg-[#1C222B] py-2.5 text-sm font-medium text-[#F5F7FA]"
                >
                  Batal
                </button>
                <button
                  onClick={handleConfirmStop}
                  className="rounded-xl bg-[#F06464] py-2.5 text-sm font-semibold text-white"
                >
                  Ya, Akhiri
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Trip Summary Modal */}
        {completedSummary && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-[#282E38] bg-[#15191F] p-6 space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#B8F36B]">
                  Trip Summary
                </p>
                <h3 className="mt-1 text-xl font-bold text-[#F5F7FA]">
                  Perjalanan Selesai
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-3">
                  <p className="text-xs text-[#929AA5]">Total Jarak</p>
                  <p className="mt-1 text-lg font-bold text-[#B8F36B] tabular-nums">
                    {
                      formatDistance(
                        completedSummary.total_distance_m,
                        settings.distance_unit
                      ).value
                    }{" "}
                    {
                      formatDistance(
                        completedSummary.total_distance_m,
                        settings.distance_unit
                      ).unitLabel
                    }
                  </p>
                </div>
                <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-3">
                  <p className="text-xs text-[#929AA5]">Total Durasi</p>
                  <p className="mt-1 text-lg font-bold text-[#F5F7FA] tabular-nums">
                    {formatDuration(completedSummary.total_duration_seconds)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-3">
                  <p className="text-xs text-[#929AA5]">Rata-rata</p>
                  <p className="mt-1 text-lg font-bold text-[#F5F7FA] tabular-nums">
                    {
                      formatSpeed(
                        completedSummary.average_speed_kmh,
                        settings.speed_unit
                      ).value
                    }{" "}
                    {
                      formatSpeed(
                        completedSummary.average_speed_kmh,
                        settings.speed_unit
                      ).unitLabel
                    }
                  </p>
                </div>
                <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-3">
                  <p className="text-xs text-[#929AA5]">Kecepatan Maks</p>
                  <p className="mt-1 text-lg font-bold text-[#F5F7FA] tabular-nums">
                    {
                      formatSpeed(
                        completedSummary.max_speed_kmh,
                        settings.speed_unit
                      ).value
                    }{" "}
                    {
                      formatSpeed(
                        completedSummary.max_speed_kmh,
                        settings.speed_unit
                      ).unitLabel
                    }
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setCompletedSummary(null)}
                  className="rounded-xl border border-[#282E38] bg-[#1C222B] py-2.5 text-sm font-medium text-[#F5F7FA]"
                >
                  Tutup
                </button>
                <Link
                  href="/result"
                  className="flex items-center justify-center rounded-xl bg-[#B8F36B] py-2.5 text-sm font-semibold text-[#0B0D10]"
                >
                  Lihat Result
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
