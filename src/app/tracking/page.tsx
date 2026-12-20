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
  ArrowLeft,
  X,
  Loader2,
  RotateCcw,
  Bookmark,
  Share2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ShareRouteModal } from "@/components/trips/ShareRouteModal";
import { type GpsSignalStatus } from "@/hooks/useGpsTracker";
import { useTracking } from "@/components/tracking/TrackingProvider";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useSelectedScooter } from "@/hooks/useSelectedScooter";
import { estimateTripSeconds, remainingRouteMeters } from "@/lib/trip-estimate";
import { useSavedLocations } from "@/hooks/useSavedLocations";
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
import { getLocationIcon } from "@/lib/location-icons";
import type {
  NominatimPlace,
  Trip,
} from "@/types/database";

import { useDeviceHeading, requestHeadingPermission } from "@/hooks/useDeviceHeading";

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
      cls: "border-slate-700 bg-slate-900/95 text-slate-200",
    },
    acquiring: {
      label: "Mencari GPS...",
      cls: "border-amber-500/60 bg-slate-900/95 text-amber-400",
    },
    active: {
      label: `GPS Aktif${accuracyM ? ` (±${Math.round(accuracyM)}m)` : ""}`,
      cls: "border-lime-500/60 bg-slate-900/95 text-lime-400",
    },
    weak: {
      label: `Sinyal Lemah${accuracyM ? ` (±${Math.round(accuracyM)}m)` : ""}`,
      cls: "border-amber-500/60 bg-slate-900/95 text-amber-400",
    },
    lost: {
      label: "Sinyal GPS Hilang",
      cls: "border-red-500/60 bg-slate-900/95 text-red-400",
    },
    denied: {
      label: "Izin GPS Ditolak",
      cls: "border-red-500/60 bg-slate-900/95 text-red-400",
    },
    unsupported: {
      label: "GPS Tidak Didukung",
      cls: "border-red-500/60 bg-slate-900/95 text-red-400",
    },
  };
  const info = map[status];
  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-md backdrop-blur-md ${info.cls}`}
    >
      <Wifi className="h-3 w-3" />
      <span>{info.label}</span>
    </div>
  );
}

export default function TrackingPage() {
  const { settings } = useUserSettings();
  const selectedScooter = useSelectedScooter();
  const [estimateClock, setEstimateClock] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setEstimateClock(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const {
    locations: savedLocations,
    isLocationSaved,
    saveLocation,
  } = useSavedLocations();
  const { showToast } = useToast();

  const {
    tracker,
    mode,
    setMode,
    confirmedDest,
    setConfirmedDest,
    plannedRoute,
    setPlannedRoute,
    pendingRouteTarget,
    setPendingRouteTarget,
  } = useTracking();

  const isEn = settings.language === "en";

  const [followUser, setFollowUser] = useState(true);
  const [shareSummaryOpen, setShareSummaryOpen] = useState(false);

  // Route mode state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [routingLoading, setRoutingLoading] = useState(false);
  const routeRequestRef = useRef(0);
  useEffect(() => () => { routeRequestRef.current += 1; }, []);
  const lastRerouteAtRef = useRef<number>(0);
  const skipNextAutoSearchRef = useRef(false);

  // Modals
  const [showStopConfirm, setShowStopConfirm] = useState(false);
  const [completedSummary, setCompletedSummary] = useState<Trip | null>(null);

  // Start GPS preview on mount
  useEffect(() => {
    if (tracker.status === "idle") tracker.startLocationPreview();
  }, [tracker.status, tracker.startLocationPreview]);

  // Live debounced autocomplete preview as user types destination
  useEffect(() => {
    if (
      mode !== "route" ||
      tracker.status === "active" ||
      tracker.status === "paused"
    ) {
      return;
    }

    if (skipNextAutoSearchRef.current) {
      skipNextAutoSearchRef.current = false;
      return;
    }

    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const results = await searchDestination(
          q,
          controller.signal,
          tracker.currentPosition
        );
        if (!controller.signal.aborted) {
          setSearchResults(results);
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, mode, tracker.status]);

  // Search destination via Nominatim (manual submit)
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const results = await searchDestination(
        searchQuery,
        undefined,
        tracker.currentPosition
      );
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
      const requestId = ++routeRequestRef.current;
      setRoutingLoading(true);
      try {
        const route = await fetchRoute(
          tracker.currentPosition.lat,
          tracker.currentPosition.lon,
          destLat,
          destLon
        );
        if (requestId !== routeRequestRef.current) return;
        setPlannedRoute(route);
        setConfirmedDest({ lat: destLat, lon: destLon, name: destName });
        setFollowUser(false);
      } catch (err) {
        if (requestId !== routeRequestRef.current) return;
        showToast(
          err instanceof Error ? err.message : "Gagal menghitung rute OSRM.",
          "error"
        );
      } finally {
        if (requestId === routeRequestRef.current) setRoutingLoading(false);
      }
    },
    [tracker.currentPosition, showToast]
  );

  const handleSelectPlace = (place: NominatimPlace) => {
    const target = {
      lat: parseFloat(place.lat),
      lon: parseFloat(place.lon),
      name: place.display_name.split(",")[0].trim(),
    };
    skipNextAutoSearchRef.current = true;
    setSearchQuery(target.name);
    setSearchResults([]);
    setConfirmedDest(target);
    setPlannedRoute(null);
    setPendingRouteTarget(target);
  };

  // Auto-calculate route when returning from /tracking/addresses
  useEffect(() => {
    if (!pendingRouteTarget || !tracker.currentPosition) return;
    const target = pendingRouteTarget;
    setPendingRouteTarget(null);
    if (searchQuery !== target.name) {
      skipNextAutoSearchRef.current = true;
      setSearchQuery(target.name);
    }
    void calculateRouteTo(target.lat, target.lon, target.name);
  }, [
    pendingRouteTarget,
    searchQuery,
    tracker.currentPosition,
    calculateRouteTo,
    setPendingRouteTarget,
  ]);

  const handleSavePlace = async (place: NominatimPlace) => {
    const lat = parseFloat(place.lat);
    const lon = parseFloat(place.lon);
    const shortName = place.display_name.split(",")[0].trim();
    const res = await saveLocation({
      name: shortName,
      display_name: place.display_name,
      latitude: lat,
      longitude: lon,
    });
    if (res.alreadySaved) {
      showToast(`"${shortName}" sudah tersimpan.`, "info");
    } else if (res.ok) {
      showToast(`Lokasi "${shortName}" disimpan.`, "success");
    }
  };

  const handleSaveConfirmedDest = async () => {
    if (!confirmedDest) return;
    const res = await saveLocation({
      name: confirmedDest.name,
      display_name: confirmedDest.name,
      latitude: confirmedDest.lat,
      longitude: confirmedDest.lon,
    });
    if (res.alreadySaved) {
      showToast(`"${confirmedDest.name}" sudah tersimpan.`, "info");
    } else if (res.ok) {
      showToast(`Lokasi "${confirmedDest.name}" disimpan.`, "success");
    }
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

  const plannedDurationSeconds = estimateTripSeconds(
    plannedRoute?.distanceMeters ?? 0, selectedScooter?.maxSpeedKmh
  );
  const remainingMetrics = useMemo(() => {
    const remainingM = plannedRoute && tracker.currentPosition
      ? remainingRouteMeters(plannedRoute.coordinates, tracker.currentPosition)
      : plannedRoute?.distanceMeters ?? 0;
    return {
      remainingM,
      remainingS: estimateTripSeconds(remainingM, selectedScooter?.maxSpeedKmh,
        tracker.averageSpeedKmh, tracker.activeDurationSeconds),
    };
  }, [plannedRoute, tracker.currentPosition, selectedScooter?.maxSpeedKmh,
    tracker.averageSpeedKmh, tracker.activeDurationSeconds]);
  const plannedEta = new Date(estimateClock + plannedDurationSeconds * 1000)
    .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const heading = useDeviceHeading();

  const handleStart = async () => {
    void requestHeadingPermission();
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
    routeRequestRef.current += 1;
    setPlannedRoute(null);
    setConfirmedDest(null);
    setPendingRouteTarget(null);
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
    <AppShell fullBleed hideMobileNav>
      <div className="relative h-dvh w-full overflow-hidden">
        {/* Interactive Fullscreen Map */}
        <LiveTrackingMap
          currentPosition={tracker.currentPosition}
          destination={mode === "route" ? confirmedDest : null}
          plannedRouteCoords={
            mode === "route" && plannedRoute ? plannedRoute.coordinates : []
          }
          heading={heading}
          isDriving={tracker.status === "active"}
          recordedPoints={isTracking ? tracker.points : []}
          followUser={followUser}
          shiftControlsDown={!isTracking && mode === "route"}
          onUserPan={() => setFollowUser(false)}
          onRecenter={() => {
            void requestHeadingPermission();
            setFollowUser(true);
          }}
        />

        {!tracker.isOnline && isTracking && (
          <div role="status" className="absolute inset-x-4 top-28 z-[600] rounded-xl bg-amber-950/95 p-3 text-center text-xs text-amber-100">
            Offline — titik GPS disimpan di perangkat dan disinkronkan saat online kembali.
          </div>
        )}
        {/* Top Bar: GPS Status + Warnings / Route Search */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex flex-col gap-2.5 pt-[calc(env(safe-area-inset-top)+2rem)] px-3 pb-2.5 md:pt-5 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <div className="pointer-events-auto">
              <GpsStatusPill
                status={tracker.gpsStatus}
                accuracyM={tracker.currentPosition?.accuracyM}
              />
            </div>
          </div>

          {/* Background Warning */}
          {tracker.isBackgroundWarning && (
            <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-[#15191F]/95 px-3 py-2 text-[11px] text-amber-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>
                  GPS browser dapat terhenti jika layar dikunci / tab ditutup.
                </span>
              </div>
              <button
                onClick={tracker.dismissBackgroundWarning}
                className="p-1 text-[#929AA5] hover:text-[#F5F7FA]"
                aria-label="Tutup peringatan"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* GPS Error */}
          {tracker.gpsError && (
            <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-[#F06464]/40 bg-[#15191F]/95 px-3 py-2 text-[11px] text-[#F06464]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{tracker.gpsError}</span>
            </div>
          )}

          {/* Recoverable Interrupted Session */}
          {!isTracking && tracker.recoverableTrip && (
            <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-xl border border-[#B8F36B]/40 bg-[#15191F]/95 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-[#F5F7FA] truncate">
                  Sesi sebelumnya ditemukan
                </p>
                <p className="text-[11px] text-[#929AA5]">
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
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  onClick={tracker.discardRecoverableSession}
                  className="rounded-lg border border-[#282E38] px-2.5 py-1.5 text-[11px] text-[#929AA5] hover:text-[#F5F7FA]"
                >
                  Buang
                </button>
                <button
                  onClick={tracker.recoverSession}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#B8F36B] px-2.5 py-1.5 text-[11px] font-semibold text-[#0B0D10]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Lanjut</span>
                </button>
              </div>
            </div>
          )}

          {/* Route Search Bar (Idle + Route Mode) */}
          {!isTracking && mode === "route" && (
            <div className="pointer-events-auto mx-auto w-full min-w-0 max-w-lg space-y-1.5">
              <form onSubmit={handleSearch} className="w-full">
                <div className="relative w-full">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#929AA5]" />
                  <input
                    type="text"
                    enterKeyHint="search"
                    value={searchQuery}
                    onChange={(e) => {
                      skipNextAutoSearchRef.current = false;
                      setSearchQuery(e.target.value);
                    }}
                    placeholder={
                      isEn ? "Search destination..." : "Cari tujuan..."
                    }
                    className="w-full rounded-xl border border-[#282E38] bg-[#15191F]/95 py-2.5 pl-9 pr-9 text-base sm:text-sm text-[#F5F7FA] placeholder-[#929AA5] focus:border-[#B8F36B] focus:outline-none"
                  />
                  {searching ? (
                    <Loader2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#B8F36B]" />
                  ) : (
                    (searchQuery || confirmedDest) && (
                      <button
                        type="button"
                        onClick={() => {
                          routeRequestRef.current += 1;
                          setRoutingLoading(false);
                          setSearchQuery("");
                          setSearchResults([]);
                          setPendingRouteTarget(null);
                          setConfirmedDest(null);
                          setPlannedRoute(null);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#929AA5] hover:text-[#F5F7FA]"
                        aria-label="Hapus pencarian"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )
                  )}
                </div>
              </form>

              {searchResults.length > 0 && (
                <div className="max-h-48 overflow-y-auto rounded-xl border border-[#282E38] bg-[#15191F] p-1.5">
                  {searchResults.map((place) => {
                    const pLat = parseFloat(place.lat);
                    const pLon = parseFloat(place.lon);
                    const saved = isLocationSaved(pLat, pLon);
                    const distM = tracker.currentPosition
                      ? haversineDistanceMeters(
                          tracker.currentPosition.lat,
                          tracker.currentPosition.lon,
                          pLat,
                          pLon
                        )
                      : null;
                    const distLabel =
                      distM !== null
                        ? formatDistance(distM, settings.distance_unit)
                        : null;
                    return (
                      <div
                        key={place.place_id}
                        className="flex items-start gap-1.5 rounded-lg px-2 py-1.5 text-[#F5F7FA] transition-colors hover:bg-[#1C222B]"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectPlace(place)}
                          className="flex flex-1 items-start gap-2 text-left text-xs min-w-0"
                        >
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <span className="line-clamp-2">
                              {place.display_name}
                            </span>
                            {distLabel && (
                              <span className="mt-0.5 inline-block text-[10px] font-semibold text-[#B8F36B]">
                                {distLabel.value} {distLabel.unitLabel} dari lokasi Anda
                              </span>
                            )}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSavePlace(place)}
                          title={saved ? "Lokasi tersimpan" : "Simpan lokasi"}
                          aria-label={
                            saved ? "Lokasi tersimpan" : "Simpan lokasi"
                          }
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
                            saved
                              ? "text-[#B8F36B]"
                              : "text-[#929AA5] hover:bg-[#282E38] hover:text-[#F5F7FA]"
                          }`}
                        >
                          <Bookmark
                            className={`h-4 w-4 ${saved ? "fill-current" : ""}`}
                          />
                        </button>
                      </div>
                    );
                  })}

                </div>
              )}

              {/* Saved Locations Quick Access — Filter Chips */}
              {searchResults.length === 0 && (
                <div className="flex w-full max-w-full min-w-0 items-center justify-between gap-1.5 py-0.5">
                  <div
                    onWheel={(e) => {
                      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                        e.currentTarget.scrollLeft += e.deltaY;
                      }
                    }}
                    className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto touch-pan-x overscroll-x-contain no-scrollbar"
                  >
                    {savedLocations.slice(0, 3).map((loc) => {
                      const isActive =
                        confirmedDest &&
                        Math.abs(confirmedDest.lat - loc.latitude) < 0.0005 &&
                        Math.abs(confirmedDest.lon - loc.longitude) < 0.0005;
                      const LocIcon = getLocationIcon(loc.icon);
                      return (
                        <button
                          key={loc.id}
                          type="button"
                          onClick={() => {
                            skipNextAutoSearchRef.current = true;
                            setSearchQuery(loc.name);
                            void calculateRouteTo(
                              loc.latitude,
                              loc.longitude,
                              loc.name
                            );
                          }}
                          className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-colors max-w-[180px] truncate shadow-sm ${
                            isActive
                              ? "border-[#B8F36B] bg-[#B8F36B] text-[#0B0D10]"
                              : "border-[#282E38] bg-[#15191F] text-[#F5F7FA] hover:border-[#3A4250]"
                          }`}
                        >
                          <LocIcon
                            className={`h-4 w-4 shrink-0 ${
                              isActive ? "text-[#0B0D10]" : "text-[#B8F36B]"
                            }`}
                          />
                          <span className="truncate">{loc.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  <Link
                    href="/tracking/addresses"
                    aria-label={isEn ? "Choose an address" : "Pilih Alamat"}
                    title={isEn ? "Choose an address" : "Pilih Alamat"}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#282E38] bg-[#15191F]/95 text-[#B8F36B] shadow-sm transition-colors hover:border-[#B8F36B] hover:bg-[#1C222B] active:bg-[#1C222B]"
                  >
                    <Bookmark className="h-4 w-4 fill-current" />
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* Turn-by-turn banner during active Route driving */}
          {isTracking &&
            tracker.tripType === "route" &&
            plannedRoute?.steps[0] && (
              <div className="pointer-events-auto mx-auto flex w-full max-w-lg items-center gap-2.5 rounded-xl border border-[#282E38] bg-[#15191F]/95 px-3.5 py-2 text-xs sm:text-sm">
                <Navigation className="h-4 w-4 shrink-0 text-[#B8F36B]" />
                <span className="truncate font-medium text-[#F5F7FA]">
                  {plannedRoute.steps[0].instruction}
                </span>
              </div>
            )}
        </div>

        {/* Bottom Control Panel */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1rem)] md:bottom-6 z-[500] px-3 sm:px-4">
          <div className="pointer-events-auto relative mx-auto w-full max-w-lg rounded-2xl border border-[#282E38] bg-[#15191F]/95 p-3.5 sm:p-4 backdrop-blur-md shadow-xl">
            <Link
              href="/home"
              aria-label="Back to Home"
              title="Back to Home"
              className="absolute -top-14 left-0 flex h-11 w-11 items-center justify-center rounded-full border border-[#282E38] bg-[#15191F]/95 text-[#F5F7FA] shadow-lg backdrop-blur-md transition-colors hover:border-[#B8F36B] hover:text-[#B8F36B]"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            {!isTracking ? (
              <div className="space-y-3">
                {/* Thumb-accessible Mode Switcher */}
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#282E38] bg-[#0B0D10] p-1">
                  <button
                    type="button"
                    onClick={() => setMode("free_drive")}
                    className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      mode === "free_drive"
                        ? "bg-[#B8F36B] text-[#0B0D10]"
                        : "text-[#929AA5] hover:text-[#F5F7FA]"
                    }`}
                  >
                    {isEn ? "Free Drive" : "Bebas"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("route")}
                    className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      mode === "route"
                        ? "bg-[#B8F36B] text-[#0B0D10]"
                        : "text-[#929AA5] hover:text-[#F5F7FA]"
                    }`}
                  >
                    {isEn ? "Route" : "Rute"}
                  </button>
                </div>
                {mode === "route" && confirmedDest && plannedRoute ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <span className="truncate text-xs font-semibold text-[#F5F7FA]">
                        Tujuan: {confirmedDest.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSaveConfirmedDest()}
                        className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isLocationSaved(confirmedDest.lat, confirmedDest.lon)
                            ? "border-[#B8F36B]/40 bg-[#B8F36B]/15 text-[#B8F36B]"
                            : "border-[#282E38] bg-[#0B0D10] text-[#929AA5] hover:border-[#B8F36B] hover:text-[#F5F7FA]"
                        }`}
                      >
                        <Bookmark
                          className={`h-4 w-4 ${
                            isLocationSaved(
                              confirmedDest.lat,
                              confirmedDest.lon
                            )
                              ? "fill-current"
                              : ""
                          }`}
                        />
                        <span>
                          {isLocationSaved(confirmedDest.lat, confirmedDest.lon)
                            ? "Saved"
                            : "Save Location"}
                        </span>
                      </button>
                    </div>
                    <p className="text-[10px] text-[#929AA5]">
                      Estimate at {selectedScooter?.maxSpeedKmh ?? 15} km/h
                      {selectedScooter ? ` · ${selectedScooter.brand} ${selectedScooter.model}` : " · default speed"}
                    </p>
                    <div className="grid grid-cols-3 divide-x divide-[#282E38] rounded-xl border border-[#282E38] bg-[#0B0D10] py-2.5 text-center">
                    <div className="px-2">
                      <p className="text-[10px] uppercase tracking-wider text-[#929AA5]">
                        Distance
                      </p>
                      <p className="mt-0.5 text-xs sm:text-sm font-bold text-[#F5F7FA] tabular-nums">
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
                    <div className="px-2">
                      <p className="text-[10px] uppercase tracking-wider text-[#929AA5]">
                        Time
                      </p>
                      <p className="mt-0.5 text-xs sm:text-sm font-bold text-[#F5F7FA] tabular-nums">
                        {formatDuration(plannedDurationSeconds)}
                      </p>
                    </div>
                    <div className="px-2">
                      <p className="text-[10px] uppercase tracking-wider text-[#929AA5]">
                        ETA
                      </p>
                      <p className="mt-0.5 text-xs sm:text-sm font-bold text-[#B8F36B] tabular-nums">
                        {plannedEta}
                      </p>
                    </div>
                  </div>
                  </div>
                ) : (
                  <p className="text-center text-[11px] text-[#929AA5]">
                    {routingLoading || (pendingRouteTarget && !tracker.currentPosition)
                      ? isEn ? "Preparing your route..." : "Menyiapkan rute Anda..."
                      : mode === "free_drive"
                      ? isEn
                        ? "Record distance, duration, and route live."
                        : "Rekam jarak, durasi, dan rute secara langsung."
                      : isEn
                        ? "Search above and tap an address to select it."
                        : "Cari tujuan di atas lalu ketuk alamat untuk memilihnya."}
                  </p>
                )}

                <button
                  onClick={handleStart}
                  disabled={mode === "route" && (!confirmedDest || !plannedRoute || routingLoading)}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#B8F36B] px-5 py-3 text-sm font-bold text-[#0B0D10] transition-colors active:bg-[#A6E355] hover:bg-[#A6E355] disabled:opacity-40"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{isEn ? "Start" : "Mulai"}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Real-time Telemetry Strip */}
                <div className="grid grid-cols-3 divide-x divide-[#282E38] rounded-xl border border-[#282E38] bg-[#0B0D10] py-2.5 text-center">
                  <div className="px-1.5">
                    <p className="text-[10px] uppercase tracking-wider text-[#929AA5]">
                      Distance
                    </p>
                    <p className="mt-0.5 text-base sm:text-lg font-bold tabular-nums text-[#B8F36B]">
                      {distFmt.value}{" "}
                      <span className="text-[10px]">{distFmt.unitLabel}</span>
                    </p>
                  </div>
                  <div className="px-1.5">
                    <p className="text-[10px] uppercase tracking-wider text-[#929AA5]">
                      Time
                    </p>
                    <p className="mt-0.5 text-base sm:text-lg font-bold tabular-nums text-[#F5F7FA]">
                      {formatDuration(tracker.activeDurationSeconds)}
                    </p>
                  </div>
                  <div className="px-1.5">
                    <p className="text-[10px] uppercase tracking-wider text-[#929AA5]">
                      {isEn ? "Speed" : "Kecepatan"}
                    </p>
                    <p className="mt-0.5 text-base sm:text-lg font-bold tabular-nums text-[#F5F7FA]">
                      {currSpeedFmt.value}{" "}
                      <span className="text-[10px] text-[#929AA5]">
                        {currSpeedFmt.unitLabel}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Secondary Telemetry */}
                <div className="flex items-center justify-between px-1 text-[11px] text-[#929AA5]">
                  <span>
                    {isEn ? "Avg" : "Rata-rata"}{" "}
                    <strong className="text-[#F5F7FA]">
                      {avgSpeedFmt.value} {avgSpeedFmt.unitLabel}
                    </strong>
                  </span>
                  {tracker.tripType === "route" ? (
                    <span>
                      {isEn ? "Left" : "Sisa"}{" "}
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
                      {isEn ? "Max" : "Maks"}{" "}
                      <strong className="text-[#F5F7FA]">
                        {maxSpeedFmt.value} {maxSpeedFmt.unitLabel}
                      </strong>
                    </span>
                  )}
                </div>

                {/* Controls */}
                <div className="grid grid-cols-2 gap-2.5">
                  {tracker.status === "active" ? (
                    <button
                      onClick={tracker.pauseTracking}
                      className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#282E38] bg-[#1C222B] py-2.5 text-xs sm:text-sm font-semibold text-[#F5F7FA] hover:border-[#B8F36B]/50"
                    >
                      <Pause className="h-4 w-4" />
                      <span>{isEn ? "Pause" : "Jeda"}</span>
                    </button>
                  ) : (
                    <button
                      onClick={tracker.resumeTracking}
                      className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#B8F36B] py-2.5 text-xs sm:text-sm font-semibold text-[#0B0D10] hover:bg-[#A6E355]"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>{isEn ? "Resume" : "Lanjut"}</span>
                    </button>
                  )}

                  <button
                    onClick={() => setShowStopConfirm(true)}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#F06464]/40 bg-[#F06464]/15 py-2.5 text-xs sm:text-sm font-semibold text-[#F06464] hover:bg-[#F06464]/25"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>{isEn ? "Stop" : "Berhenti"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Stop Confirmation Modal */}
        {showStopConfirm && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[#282E38] bg-[#15191F] p-6 space-y-4">
              <h3 className="text-lg font-bold text-[#F5F7FA]">
                {isEn ? "End Trip?" : "Akhiri Perjalanan?"}
              </h3>
              <p className="text-sm text-[#929AA5]">
                {isEn
                  ? "GPS tracking will stop and your trip will be saved to your history."
                  : "Tracking GPS akan dihentikan dan data perjalanan akan disimpan ke riwayat Anda."}
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  onClick={() => setShowStopConfirm(false)}
                  className="rounded-xl border border-[#282E38] bg-[#1C222B] py-2.5 text-sm font-medium text-[#F5F7FA]"
                >
                  {isEn ? "Cancel" : "Batal"}
                </button>
                <button
                  onClick={handleConfirmStop}
                  className="rounded-xl bg-[#F06464] py-2.5 text-sm font-semibold text-white"
                >
                  {isEn ? "Yes, End Trip" : "Ya, Akhiri"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Trip Summary Modal */}
        {completedSummary && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/80 p-4">
            <div className="w-full max-w-md rounded-2xl border border-[#282E38] bg-[#15191F] p-6 space-y-5">
              <h3 className="text-xl font-bold text-[#F5F7FA]">
                {isEn ? "Trip Completed" : "Perjalanan Selesai"}
              </h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-3">
                  <p className="text-xs text-[#929AA5]">
                    Distance
                  </p>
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
                  <p className="text-xs text-[#929AA5]">
                    Time
                  </p>
                  <p className="mt-1 text-lg font-bold text-[#F5F7FA] tabular-nums">
                    {formatDuration(completedSummary.total_duration_seconds)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-3">
                  <p className="text-xs text-[#929AA5]">
                    {isEn ? "Avg Speed" : "Rata-rata"}
                  </p>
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
                  <p className="text-xs text-[#929AA5]">
                    {isEn ? "Max Speed" : "Kecepatan Maks"}
                  </p>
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

              <div className="grid grid-cols-3 gap-2.5">
                <button
                  onClick={() => setCompletedSummary(null)}
                  className="rounded-xl border border-[#282E38] bg-[#1C222B] py-2.5 text-xs font-semibold text-[#F5F7FA]"
                >
                  {isEn ? "Close" : "Tutup"}
                </button>
                <button
                  type="button"
                  onClick={() => setShareSummaryOpen(true)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#B8F36B]/50 bg-[#B8F36B]/10 py-2.5 text-xs font-bold text-[#B8F36B] hover:bg-[#B8F36B]/20"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{isEn ? "Share PNG" : "Bagikan"}</span>
                </button>
                <Link
                  href="/home"
                  className="flex items-center justify-center rounded-xl bg-[#B8F36B] py-2.5 text-xs font-bold text-[#0B0D10]"
                >
                  {isEn ? "Home" : "Ringkasan"}
                </Link>
              </div>
            </div>
          </div>
        )}

        {completedSummary && shareSummaryOpen && (
          <ShareRouteModal
            trip={completedSummary}
            onClose={() => setShareSummaryOpen(false)}
          />
        )}
      </div>
    </AppShell>
  );
}
