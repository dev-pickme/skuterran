"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Navigation,
  Play,
  Pause,
  Square,
  AlertTriangle,
  MapPin,
  X,
  Loader2,
  RotateCcw,
  Bookmark,
  Share2,
  CheckCircle2,
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Volume2,
  VolumeX,
  Maximize2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ShareRouteModal } from "@/components/trips/ShareRouteModal";
import { useTracking } from "@/components/tracking/TrackingProvider";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useSelectedScooter } from "@/hooks/useSelectedScooter";
import { estimateTripSeconds } from "@/lib/trip-estimate";
import { useSavedLocations } from "@/hooks/useSavedLocations";
import { useToast } from "@/components/ui/Toast";
import {
  distanceToRouteMeters,
  formatDistance,
  formatDuration,
  formatEtaTime,
  formatSpeed,
  haversineDistanceMeters,
  projectPointOntoRoute,
} from "@/lib/geo";
import {
  fetchRoute,
  reverseGeocodeDestination,
  searchDestination,
} from "@/lib/map-providers";
import { getLocationIcon } from "@/lib/location-icons";
import type {
  NominatimPlace,
  OSRMRoute,
  RouteStep,
  Trip,
} from "@/types/database";

import { useDeviceHeading, requestHeadingPermission } from "@/hooks/useDeviceHeading";

const LiveTrackingMap = dynamic(
  () => import("@/components/map/LiveTrackingMap"),
  {
    ssr: false,
    loading: () => (
      <div className="h-full w-full animate-pulse bg-[#F3F5F7]" />
    ),
  }
);

function formatManeuverDistance(meters: number, unit: "km" | "miles"): string {
  const safe = Math.max(0, meters);
  if (unit === "miles") {
    const feet = safe * 3.28084;
    if (feet < 500) return `${Math.max(10, Math.round(feet / 10) * 10)} ft`;
    return `${(safe / 1609.344).toFixed(1)} mi`;
  }
  if (safe < 950) return `${Math.max(10, Math.round(safe / 10) * 10)} m`;
  return `${(safe / 1000).toFixed(1)} km`;
}

function renderManeuverIcon(step: RouteStep | null, className = "h-7 w-7") {
  if (!step) return <ArrowUp className={className} />;
  if (step.type === "arrive") return <Flag className={className} />;
  if (step.modifier === "uturn") return <RotateCcw className={className} />;
  if (step.modifier?.includes("left")) return <CornerUpLeft className={className} />;
  if (step.modifier?.includes("right")) return <CornerUpRight className={className} />;
  return <ArrowUp className={className} />;
}

export default function TrackingPage() {
  const { settings, updateSettings } = useUserSettings();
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
  const [overviewMode, setOverviewMode] = useState(false);
  const [recenterRequest, setRecenterRequest] = useState(0);
  const [shareSummaryOpen, setShareSummaryOpen] = useState(false);

  // Route mode state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [routingLoading, setRoutingLoading] = useState(false);
  const [rerouting, setRerouting] = useState(false);
  const [arrivedAtDest, setArrivedAtDest] = useState(false);
  const [routeOptions, setRouteOptions] = useState<OSRMRoute[]>(() =>
    plannedRoute ? [plannedRoute, ...(plannedRoute.alternatives ?? [])] : []
  );
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [activeStepIdx, setActiveStepIdx] = useState(1);

  const routeRequestRef = useRef(0);
  useEffect(() => () => { routeRequestRef.current += 1; }, []);
  const lastRerouteAtRef = useRef<number>(0);
  const offRouteSinceRef = useRef<number | null>(null);
  const lastSpokenKeyRef = useRef<string>("");
  const skipNextAutoSearchRef = useRef(false);

  const speakGuidance = useCallback(
    (text: string) => {
      if (!settings.voice_navigation || typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = settings.language === "en" ? "en-US" : "id-ID";
        utterance.rate = 1.02;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore speech synthesis errors on restricted mobile WebViews.
      }
    },
    [settings.voice_navigation, settings.language]
  );

  // Spark's Route Here link carries exact parking coordinates. Enter route mode
  // and wait for the live GPS fix; the pending-route effect below calculates it.
  const parkingRouteAppliedRef = useRef(false);
  useEffect(() => {
    if (parkingRouteAppliedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const name = params.get("destination")?.trim();
    const lat = Number(params.get("lat"));
    const lon = Number(params.get("lon"));
    if (!name || !params.has("lat") || !params.has("lon") || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
    parkingRouteAppliedRef.current = true;
    const target = { lat, lon, name };
    skipNextAutoSearchRef.current = true;
    setMode("route");
    setSearchQuery(name);
    setConfirmedDest(target);
    setPlannedRoute(null);
    setPendingRouteTarget(target);
  }, [setConfirmedDest, setMode, setPendingRouteTarget, setPlannedRoute]);

  // Modals
  const [showStopConfirm, setShowStopConfirm] = useState(false);
  const [completedSummary, setCompletedSummary] = useState<Trip | null>(null);

  // Start GPS preview on mount
  useEffect(() => {
    if (tracker.status === "idle") tracker.startLocationPreview();
  }, [tracker.status, tracker.startLocationPreview]);

  useEffect(() => {
    if (tracker.gpsError) showToast(tracker.gpsError, "error");
  }, [tracker.gpsError, showToast]);

  const lastGpsStatus = useRef(tracker.gpsStatus);
  useEffect(() => {
    if (lastGpsStatus.current !== tracker.gpsStatus && ["lost", "denied", "unsupported"].includes(tracker.gpsStatus) && !tracker.gpsError) {
      showToast(tracker.gpsStatus === "denied" ? "Izin GPS ditolak." : tracker.gpsStatus === "unsupported" ? "GPS tidak didukung perangkat ini." : "Sinyal GPS hilang.", "error");
    }
    lastGpsStatus.current = tracker.gpsStatus;
  }, [tracker.gpsStatus, tracker.gpsError, showToast]);

  // Live debounced autocomplete preview as user types destination
  useEffect(() => {
    if (
      mode !== "route" ||
      confirmedDest ||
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
  }, [searchQuery, mode, tracker.status, confirmedDest]);

  // Search destination via Nominatim (manual submit)
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || confirmedDest) return;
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

  const clearDestination = useCallback(() => {
    routeRequestRef.current += 1;
    setRoutingLoading(false);
    setRerouting(false);
    setConfirmedDest(null);
    setPlannedRoute(null);
    setPendingRouteTarget(null);
    setRouteOptions([]);
    setSelectedRouteIdx(0);
    setActiveStepIdx(1);
    setSearchQuery("");
    setSearchResults([]);
    setArrivedAtDest(false);
    setOverviewMode(false);
    setFollowUser(true);
    setRecenterRequest((r) => r + 1);
  }, [setConfirmedDest, setPendingRouteTarget, setPlannedRoute]);

  const calculateRouteTo = useCallback(
    async (
      destLat: number,
      destLon: number,
      destName: string,
      options?: { preserveFollow?: boolean; isReroute?: boolean }
    ) => {
      if (!tracker.currentPosition) {
        showToast(
          isEn
            ? "Waiting for current GPS position to calculate route."
            : "Menunggu posisi GPS saat ini untuk menghitung rute.",
          "info"
        );
        return;
      }
      const requestId = ++routeRequestRef.current;
      if (options?.isReroute) {
        setRerouting(true);
      } else {
        setRoutingLoading(true);
      }
      try {
        const route = await fetchRoute(
          tracker.currentPosition.lat,
          tracker.currentPosition.lon,
          destLat,
          destLon,
          undefined,
          { alternatives: !options?.isReroute, isEn }
        );
        if (requestId !== routeRequestRef.current) return;
        const allOptions = [route, ...(route.alternatives ?? [])];
        setRouteOptions(allOptions);
        setSelectedRouteIdx(0);
        setActiveStepIdx(route.steps.length > 1 ? 1 : 0);
        lastSpokenKeyRef.current = "";
        setArrivedAtDest(false);
        setPlannedRoute(route);
        setConfirmedDest({ lat: destLat, lon: destLon, name: destName });
        if (!options?.preserveFollow) {
          setOverviewMode(false);
          setFollowUser(false);
        }
      } catch (err) {
        if (requestId !== routeRequestRef.current) return;
        if (!options?.isReroute) {
          showToast(
            err instanceof Error
              ? err.message
              : isEn
                ? "Failed to calculate route."
                : "Gagal menghitung rute OSRM.",
            "error"
          );
        }
      } finally {
        if (requestId === routeRequestRef.current) {
          setRoutingLoading(false);
          setRerouting(false);
        }
      }
    },
    [
      tracker.currentPosition,
      isEn,
      showToast,
      setConfirmedDest,
      setPlannedRoute,
    ]
  );

  const handleSelectAlternative = useCallback(
    (index: number) => {
      const chosen = routeOptions[index];
      if (!chosen) return;
      setSelectedRouteIdx(index);
      setActiveStepIdx(chosen.steps.length > 1 ? 1 : 0);
      setPlannedRoute(chosen);
    },
    [routeOptions, setPlannedRoute]
  );

  const handleMapTap = useCallback(
    (lat: number, lon: number) => {
      if (mode !== "route" || tracker.status === "active" || tracker.status === "paused") {
        return;
      }
      const fallbackName = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
      skipNextAutoSearchRef.current = true;
      setSearchQuery(fallbackName);
      setSearchResults([]);
      setConfirmedDest({ lat, lon, name: fallbackName });
      const tapRequestBeforeRoute = routeRequestRef.current + 1;
      void calculateRouteTo(lat, lon, fallbackName);
      void reverseGeocodeDestination(lat, lon).then((resolved) => {
        if (routeRequestRef.current !== tapRequestBeforeRoute) return;
        skipNextAutoSearchRef.current = true;
        setSearchQuery(resolved);
        setConfirmedDest((prev) =>
          prev && Math.abs(prev.lat - lat) < 0.0001 && Math.abs(prev.lon - lon) < 0.0001
            ? { ...prev, name: resolved }
            : prev
        );
      });
    },
    [mode, tracker.status, setConfirmedDest, calculateRouteTo]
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

  const routeProjection = useMemo(() => {
    if (!plannedRoute || !tracker.currentPosition) return null;
    return projectPointOntoRoute(
      tracker.currentPosition.lat,
      tracker.currentPosition.lon,
      plannedRoute.coordinates
    );
  }, [plannedRoute, tracker.currentPosition]);

  const stepRemainingDistances = useMemo(() => {
    if (!plannedRoute || plannedRoute.coordinates.length < 2) return [];
    return plannedRoute.steps.map((step) => {
      if (!step.location) return 0;
      return (
        projectPointOntoRoute(
          step.location[0],
          step.location[1],
          plannedRoute.coordinates
        )?.remainingMeters ?? 0
      );
    });
  }, [plannedRoute]);

  // Advance turn-by-turn maneuver index monotonically as rider progresses along route
  useEffect(() => {
    if (
      tracker.status !== "active" ||
      tracker.tripType !== "route" ||
      !plannedRoute ||
      !routeProjection
    ) {
      return;
    }
    const totalSteps = plannedRoute.steps.length;
    if (totalSteps <= 1) return;

    let nextIdx = activeStepIdx;
    while (nextIdx < totalSteps - 1) {
      const maneuverRemainingM = stepRemainingDistances[nextIdx] ?? 0;
      if (routeProjection.remainingMeters < maneuverRemainingM - 15) {
        nextIdx += 1;
      } else {
        break;
      }
    }
    if (nextIdx !== activeStepIdx) {
      setActiveStepIdx(nextIdx);
    }
  }, [
    tracker.status,
    tracker.tripType,
    plannedRoute,
    routeProjection,
    stepRemainingDistances,
    activeStepIdx,
  ]);

  const currentStep = useMemo(() => {
    if (!plannedRoute || plannedRoute.steps.length === 0) return null;
    return (
      plannedRoute.steps[Math.min(activeStepIdx, plannedRoute.steps.length - 1)] ??
      plannedRoute.steps[0]
    );
  }, [plannedRoute, activeStepIdx]);

  const nextStep = useMemo(() => {
    if (!plannedRoute || activeStepIdx + 1 >= plannedRoute.steps.length) {
      return null;
    }
    return plannedRoute.steps[activeStepIdx + 1];
  }, [plannedRoute, activeStepIdx]);

  const distanceToTurnM = useMemo(() => {
    if (!plannedRoute || !currentStep) return 0;
    const stepRem = stepRemainingDistances[Math.min(activeStepIdx, stepRemainingDistances.length - 1)] ?? 0;
    const riderRem = routeProjection?.remainingMeters ?? plannedRoute.distanceMeters;
    return Math.max(0, riderRem - stepRem);
  }, [plannedRoute, currentStep, stepRemainingDistances, activeStepIdx, routeProjection]);

  // Voice announcement when entering a new turn maneuver
  useEffect(() => {
    if (
      tracker.status !== "active" ||
      tracker.tripType !== "route" ||
      !currentStep ||
      arrivedAtDest
    ) {
      return;
    }
    const spokenKey = `${activeStepIdx}:${currentStep.instruction}`;
    if (lastSpokenKeyRef.current === spokenKey) return;
    lastSpokenKeyRef.current = spokenKey;
    const distLabel = formatManeuverDistance(distanceToTurnM, settings.distance_unit);
    const spoken =
      currentStep.type === "arrive" || distanceToTurnM < 30
        ? currentStep.instruction
        : isEn
          ? `In ${distLabel}, ${currentStep.instruction}`
          : `Dalam ${distLabel}, ${currentStep.instruction}`;
    speakGuidance(spoken);
  }, [
    tracker.status,
    tracker.tripType,
    currentStep,
    activeStepIdx,
    arrivedAtDest,
    distanceToTurnM,
    settings.distance_unit,
    isEn,
    speakGuidance,
  ]);

  // Smart off-route recalculation & arrival detection (Google Maps behavior)
  useEffect(() => {
    if (
      tracker.status !== "active" ||
      tracker.tripType !== "route" ||
      !confirmedDest ||
      !plannedRoute ||
      !tracker.currentPosition
    ) {
      offRouteSinceRef.current = null;
      return;
    }

    const pos = tracker.currentPosition;
    const destDist = haversineDistanceMeters(
      pos.lat,
      pos.lon,
      confirmedDest.lat,
      confirmedDest.lon
    );

    if (!arrivedAtDest && destDist <= 30 && (routeProjection?.remainingMeters ?? destDist) <= 45) {
      setArrivedAtDest(true);
      offRouteSinceRef.current = null;
      const msg = isEn
        ? `You have arrived at ${confirmedDest.name}`
        : `Anda tiba di ${confirmedDest.name}`;
      showToast(msg, "success");
      speakGuidance(msg);
      return;
    }

    if (arrivedAtDest || pos.accuracyM > 45 || !navigator.onLine) {
      offRouteSinceRef.current = null;
      return;
    }

    const offRouteDist =
      routeProjection?.distanceToRouteM ??
      distanceToRouteMeters(pos.lat, pos.lon, plannedRoute.coordinates);

    if (offRouteDist <= 45) {
      offRouteSinceRef.current = null;
      return;
    }

    const now = Date.now();
    if (offRouteSinceRef.current === null) {
      offRouteSinceRef.current = now;
    }
    const deviatedMs = now - offRouteSinceRef.current;
    if ((deviatedMs >= 2500 || offRouteDist > 75) && now - lastRerouteAtRef.current >= 7000) {
      lastRerouteAtRef.current = now;
      offRouteSinceRef.current = null;
      showToast(
        isEn ? "Off route — rerouting..." : "Keluar jalur — menghitung ulang rute...",
        "info"
      );
      speakGuidance(isEn ? "Rerouting" : "Menghitung ulang rute");
      void calculateRouteTo(
        confirmedDest.lat,
        confirmedDest.lon,
        confirmedDest.name,
        { preserveFollow: true, isReroute: true }
      );
    }
  }, [
    tracker.status,
    tracker.tripType,
    tracker.currentPosition,
    confirmedDest,
    plannedRoute,
    routeProjection,
    arrivedAtDest,
    isEn,
    calculateRouteTo,
    showToast,
    speakGuidance,
  ]);

  const plannedDurationSeconds = estimateTripSeconds(
    plannedRoute?.distanceMeters ?? 0, selectedScooter?.maxSpeedKmh
  );
  const remainingMetrics = useMemo(() => {
    const remainingM =
      routeProjection?.remainingMeters ?? plannedRoute?.distanceMeters ?? 0;
    return {
      remainingM,
      remainingS: estimateTripSeconds(remainingM, selectedScooter?.maxSpeedKmh,
        tracker.averageSpeedKmh, tracker.activeDurationSeconds),
    };
  }, [routeProjection, plannedRoute, selectedScooter?.maxSpeedKmh,
    tracker.averageSpeedKmh, tracker.activeDurationSeconds]);
  const plannedEta = new Date(estimateClock + plannedDurationSeconds * 1000)
    .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const deviceHeading = useDeviceHeading();
  const isMoving =
    (tracker.currentPosition?.speedKmh ?? tracker.currentSpeedKmh) >= 2.5;
  const heading = isMoving
    ? tracker.currentPosition?.heading ?? deviceHeading
    : deviceHeading ?? tracker.currentPosition?.heading ?? null;

  const { traveledRouteCoords, activePlannedRouteCoords } = useMemo(() => {
    if (!plannedRoute) {
      return {
        traveledRouteCoords: [] as [number, number][],
        activePlannedRouteCoords: [] as [number, number][],
      };
    }
    if (
      tracker.status === "idle" ||
      tracker.tripType !== "route" ||
      !routeProjection ||
      routeProjection.distanceToRouteM > 65 ||
      plannedRoute.coordinates.length < 2
    ) {
      return {
        traveledRouteCoords: [] as [number, number][],
        activePlannedRouteCoords: plannedRoute.coordinates,
      };
    }
    const { segmentIndex, snappedLat, snappedLon } = routeProjection;
    const snapPt: [number, number] = [snappedLat, snappedLon];
    return {
      traveledRouteCoords: [...plannedRoute.coordinates.slice(0, segmentIndex + 1), snapPt],
      activePlannedRouteCoords: [snapPt, ...plannedRoute.coordinates.slice(segmentIndex + 1)],
    };
  }, [plannedRoute, tracker.status, tracker.tripType, routeProjection]);

  const alternativeRouteOverlays = useMemo(() => {
    if (tracker.status !== "idle" || mode !== "route" || routeOptions.length <= 1) {
      return [];
    }
    return routeOptions
      .map((r, index) => ({ index, coordinates: r.coordinates }))
      .filter((item) => item.index !== selectedRouteIdx);
  }, [tracker.status, mode, routeOptions, selectedRouteIdx]);

  const handleStart = async () => {
    void requestHeadingPermission();
    if (mode === "route" && !confirmedDest) {
      showToast(
        isEn
          ? "Select and confirm a destination first."
          : "Pilih dan konfirmasi lokasi tujuan terlebih dahulu.",
        "info"
      );
      return;
    }
    setOverviewMode(false);
    setFollowUser(true);
    setArrivedAtDest(false);
    await tracker.startTracking(
      mode,
      mode === "route" ? confirmedDest?.name : null
    );
  };

  const handleConfirmStop = async () => {
    setShowStopConfirm(false);
    clearDestination();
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
            mode === "route" ? activePlannedRouteCoords : []
          }
          traveledRouteCoords={
            mode === "route" ? traveledRouteCoords : []
          }
          alternativeRoutes={alternativeRouteOverlays}
          heading={heading}
          isDriving={tracker.status === "active"}
          allowTapDestination={!isTracking && mode === "route"}
          recordedPoints={isTracking ? tracker.points : []}
          followUser={followUser}
          overviewMode={overviewMode}
          recenterRequest={recenterRequest}
          onUserPan={() => {
            setFollowUser(false);
            setOverviewMode(false);
          }}
          onRecenter={() => {
            void requestHeadingPermission();
            setOverviewMode(false);
            setFollowUser(true);
            setRecenterRequest((r) => r + 1);
          }}
          onMapTap={handleMapTap}
          onSelectAlternative={handleSelectAlternative}
        />

        {!tracker.isOnline && isTracking && (
          <div role="status" className="page-inset-x absolute top-28 z-[600] rounded-xl bg-amber-950/95 p-3 text-center text-xs text-amber-100">
            Offline — titik GPS disimpan di perangkat dan disinkronkan saat online kembali.
          </div>
        )}
        {/* Top Bar: Warnings / Route Search */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex flex-col items-center gap-2.5 px-[24px] pb-2.5 pt-[calc(env(safe-area-inset-top)+44px)]">
          {/* Background Warning */}
          {(tracker.isBackgroundWarning || tracker.wakeLockUnavailable) && (
            <div className="pointer-events-auto flex w-full max-w-[382px] items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-[#FAFAFA]/95 px-3 py-2 text-xs text-amber-900 shadow-sm">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>
                  {tracker.wakeLockUnavailable
                    ? "Your browser does not support screen wake lock. Keep this PWA open during your ride so GPS tracking continues."
                    : "GPS may pause if your screen locks or the PWA is closed. Keep this screen open while riding."}
                </span>
              </div>
              <button
                onClick={tracker.dismissBackgroundWarning}
                className="p-1 text-[#768190] hover:text-[#1C1C1E]"
                aria-label="Dismiss warning"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Recoverable Interrupted Session */}
          {!isTracking && tracker.recoverableTrip && (
            <div className="pointer-events-auto flex w-full max-w-[382px] items-center justify-between gap-2 rounded-xl border border-[#37BD6B]/40 bg-[#FEFFFF]/95 px-3.5 py-2.5 text-xs shadow-md">
              <div className="min-w-0">
                <p className="truncate font-semibold text-[#1C1C1E]">
                  {isEn ? "Previous session found" : "Sesi sebelumnya ditemukan"}
                </p>
                <p className="text-xs text-[#768190]">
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
                  className="rounded-lg border border-[#E0E5E9] px-2.5 py-1.5 text-xs text-[#768190] hover:text-[#1C1C1E]"
                >
                  {isEn ? "Discard" : "Buang"}
                </button>
                <button
                  onClick={tracker.recoverSession}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#37BD6B] px-2.5 py-1.5 text-xs font-semibold text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{isEn ? "Resume" : "Lanjut"}</span>
                </button>
              </div>
            </div>
          )}

          {/* Floating Search Location Pill (Idle + Route Mode) */}
          {!isTracking && mode === "route" && (
            <div className="pointer-events-auto w-full max-w-[382px] space-y-2">
              <form onSubmit={handleSearch} className="w-full">
                <div className="relative w-full">
                  <img
                    src="/figma/tracking/icon-search.svg"
                    alt=""
                    width={24}
                    height={24}
                    className="pointer-events-none absolute left-[12px] top-1/2 h-6 w-6 -translate-y-1/2"
                  />
                  <input
                    type="text"
                    enterKeyHint="search"
                    value={searchQuery}
                    onChange={(e) => {
                      skipNextAutoSearchRef.current = false;
                      setConfirmedDest(null);
                      setPlannedRoute(null);
                      setPendingRouteTarget(null);
                      setRouteOptions([]);
                      setSelectedRouteIdx(0);
                      setSearchQuery(e.target.value);
                    }}
                    placeholder={isEn ? "Search Location" : "Cari Lokasi"}
                    className="h-[44px] w-full rounded-[24px] border border-[#F5F7F9] bg-white pl-[44px] pr-9 text-[12px] font-normal text-[#1C1C1E] shadow-[0px_4px_2px_0px_rgba(146,154,165,0.2)] placeholder:text-[12px] placeholder:font-normal placeholder:text-[#8C939E] focus:border-[#37BD6B] focus:outline-none"
                  />
                  {searching ? (
                    <Loader2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#37BD6B]" />
                  ) : (
                    (searchQuery || confirmedDest) && (
                      <button
                        type="button"
                        onClick={clearDestination}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#768190] hover:text-[#1C1C1E]"
                        aria-label="Clear search"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )
                  )}
                </div>
              </form>

              {searchResults.length > 0 && !confirmedDest && (
                <div className="max-h-52 overflow-y-auto rounded-[18px] border border-[#E0E5E9] bg-[#FEFFFF] p-1.5 shadow-lg">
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
                        className="flex items-start gap-1.5 rounded-xl px-2.5 py-2 text-[#1C1C1E] transition-colors hover:bg-[#F3F5F7]"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectPlace(place)}
                          className="flex min-w-0 flex-1 items-start gap-2 text-left text-xs"
                        >
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#37BD6B]" />
                          <div className="min-w-0 flex-1">
                            <span className="line-clamp-2">
                              {place.display_name}
                            </span>
                            {distLabel && (
                              <span className="mt-0.5 inline-block text-xs font-semibold text-[#37BD6B]">
                                {distLabel.value} {distLabel.unitLabel}{" "}
                                {isEn ? "from you" : "dari lokasi Anda"}
                              </span>
                            )}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSavePlace(place)}
                          title={saved ? "Location saved" : "Save location"}
                          aria-label={
                            saved ? "Location saved" : "Save location"
                          }
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                            saved
                              ? "text-[#37BD6B]"
                              : "text-[#768190] hover:bg-[#E0E5E9] hover:text-[#1C1C1E]"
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
            </div>
          )}

          {/* Google Maps Turn-by-turn HUD during active Route driving */}
          {isTracking &&
            tracker.tripType === "route" &&
            plannedRoute && (
              <div className="pointer-events-auto w-full max-w-[382px] overflow-hidden rounded-2xl shadow-[0_8px_24px_rgba(24,125,68,0.28)]">
                {arrivedAtDest && confirmedDest ? (
                  <div className="flex items-center justify-between gap-3 bg-[#1F8E4B] px-4 py-3 text-white">
                    <div className="flex min-w-0 items-center gap-3">
                      <Flag className="h-7 w-7 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                          {isEn ? "Arrived" : "Tiba di Tujuan"}
                        </p>
                        <p className="truncate text-sm font-bold">{confirmedDest.name}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowStopConfirm(true)}
                      className="shrink-0 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[#1F8E4B]"
                    >
                      {isEn ? "Finish" : "Selesai"}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-3 bg-[#1F8E4B] px-4 py-3 text-white">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                          {renderManeuverIcon(currentStep, "h-6 w-6")}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-base font-bold tabular-nums leading-tight">
                              {formatManeuverDistance(distanceToTurnM, settings.distance_unit)}
                            </span>
                            {rerouting && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                {isEn ? "Rerouting..." : "Rute ulang..."}
                              </span>
                            )}
                          </div>
                          <p className="line-clamp-2 text-xs font-medium leading-snug text-white/95">
                            {currentStep?.instruction}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void updateSettings({
                            voice_navigation: !settings.voice_navigation,
                          })
                        }
                        aria-label={
                          settings.voice_navigation
                            ? "Mute voice navigation"
                            : "Enable voice navigation"
                        }
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                      >
                        {settings.voice_navigation ? (
                          <Volume2 className="h-4 w-4" />
                        ) : (
                          <VolumeX className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {nextStep && (
                      <div className="flex items-center gap-2 bg-[#166E3A] px-4 py-1.5 text-[11px] text-white/90">
                        <span className="shrink-0 font-semibold text-white/75">
                          {isEn ? "Then" : "Lalu"}
                        </span>
                        {renderManeuverIcon(nextStep, "h-3.5 w-3.5 shrink-0")}
                        <span className="truncate font-medium">
                          {nextStep.instruction}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
        </div>

        {/* Bottom Sheet Overlay */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[500] flex justify-center">
          <div className="pointer-events-auto relative w-full max-w-[402px] rounded-tl-[18px] rounded-tr-[18px] bg-[#FEFFFF] px-[24px] pt-[24px] pb-[calc(env(safe-area-inset-bottom)+32px)] shadow-[0_-4px_20px_rgba(28,28,30,0.06)]">
            {/* Floating Circular Back Button */}
            <Link
              href="/home"
              aria-label="Back to Home"
              className="absolute bottom-full left-[20px] mb-[16px] block h-[52px] w-[52px] shrink-0 transition-transform active:scale-95"
            >
              <img
                src="/figma/tracking/icon-back.svg"
                alt=""
                width={52}
                height={52}
                className="pointer-events-none h-[52px] w-[52px] max-w-none"
              />
            </Link>

            {/* Floating Recenter / Overview Controls */}
            <div className="absolute bottom-full right-[24px] mb-[24px] flex items-center gap-2">
              {isTracking && tracker.tripType === "route" && plannedRoute && (
                <button
                  type="button"
                  onClick={() => {
                    const nextOverview = !overviewMode;
                    setOverviewMode(nextOverview);
                    if (nextOverview) {
                      setFollowUser(false);
                    } else {
                      void requestHeadingPermission();
                      setFollowUser(true);
                      setRecenterRequest((r) => r + 1);
                    }
                  }}
                  aria-label={overviewMode ? "Return to navigation" : "Route overview"}
                  className={`flex h-[44px] items-center gap-1.5 rounded-[50px] px-3.5 text-xs font-bold shadow-[0px_4px_4px_0px_rgba(146,154,165,0.2)] transition-all active:scale-95 ${
                    overviewMode
                      ? "bg-[#37BD6B] text-white"
                      : "bg-[#FEFFFF] text-[#1C1C1E]"
                  }`}
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>{overviewMode ? (isEn ? "Resume" : "Lanjut") : (isEn ? "Overview" : "Ringkasan")}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  void requestHeadingPermission();
                  setOverviewMode(false);
                  setFollowUser(true);
                  setRecenterRequest((request) => request + 1);
                }}
                disabled={!tracker.currentPosition}
                aria-label={isEn ? "Recenter map" : "Pusatkan lokasi"}
                aria-pressed={followUser && !overviewMode}
                title={
                  !tracker.currentPosition
                    ? isEn
                      ? "Waiting for GPS location"
                      : "Menunggu lokasi GPS"
                    : isEn
                    ? "Recenter map"
                    : "Pusatkan lokasi"
                }
                className={`flex h-[44px] w-[44px] items-center justify-center rounded-[50px] bg-[#FEFFFF] shadow-[0px_4px_4px_0px_rgba(146,154,165,0.2)] transition-all active:scale-95 disabled:cursor-wait disabled:opacity-60 ${
                  followUser && !overviewMode ? "ring-2 ring-[#37BD6B]/30" : "ring-2 ring-[#4285F4]/40"
                }`}
              >
                <img
                  src="/figma/tracking/icon-recenter.svg"
                  alt=""
                  width={24}
                  height={24}
                  className="h-6 w-6"
                />
              </button>
            </div>

            {!isTracking ? (
              <div className="flex flex-col gap-[18px]">
                {/* Route Quick Chips (inside bottom sheet, matching Figma 210:175) */}
                {mode === "route" && (
                  <div
                    onWheel={(e) => {
                      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                        e.currentTarget.scrollLeft += e.deltaY;
                      }
                    }}
                    className="-mx-[24px] flex flex-nowrap items-center gap-[8px] overflow-x-auto px-[24px] touch-pan-x overscroll-x-contain no-scrollbar"
                  >
                    {savedLocations.map((loc) => {
                      const isActive =
                        confirmedDest &&
                        Math.abs(confirmedDest.lat - loc.latitude) < 0.0005 &&
                        Math.abs(confirmedDest.lon - loc.longitude) < 0.0005;
                      const LocIcon = getLocationIcon(loc.icon);
                      return (
                        <button
                          key={loc.id}
                          type="button"
                          aria-pressed={Boolean(isActive)}
                          onClick={() => {
                            if (isActive) {
                              clearDestination();
                              return;
                            }
                            skipNextAutoSearchRef.current = true;
                            setSearchQuery(loc.name);
                            setSearchResults([]);
                            void calculateRouteTo(
                              loc.latitude,
                              loc.longitude,
                              loc.name
                            );
                          }}
                          className={`inline-flex h-[42px] max-w-[200px] shrink-0 items-center gap-[4px] rounded-[50px] border px-[12px] text-[12px] font-normal whitespace-nowrap transition-colors ${
                            isActive
                              ? "border-[#37BD6B] bg-[#37BD6B] text-[#FEFFFF]"
                              : "border-[#E0E5E9] bg-[#FEFFFF] text-[#1C1C1E] hover:border-[#37BD6B]"
                          }`}
                        >
                          {loc.icon === "station" ? (
                            <img
                              src="/figma/tracking/chip-transit.svg"
                              alt=""
                              width={24}
                              height={24}
                              className={`h-6 w-6 shrink-0 ${
                                isActive ? "brightness-0 invert" : ""
                              }`}
                            />
                          ) : (
                            <LocIcon
                              className={`h-[18px] w-[18px] shrink-0 ${
                                isActive ? "text-[#FEFFFF]" : "text-[#37BD6B]"
                              }`}
                            />
                          )}
                          <span className="truncate">{loc.name}</span>
                        </button>
                      );
                    })}

                    <Link
                      href="/tracking/addresses"
                      aria-label={isEn ? "Saved Locations" : "Lokasi Tersimpan"}
                      className="inline-flex h-[42px] shrink-0 items-center gap-[4px] rounded-[50px] border border-[#E0E5E9] bg-[#FEFFFF] px-[12px] text-[12px] font-normal text-[#1C1C1E] whitespace-nowrap transition-colors hover:border-[#37BD6B]"
                    >
                      <Bookmark className="h-[18px] w-[18px] shrink-0 text-[#37BD6B]" />
                      <span>{savedLocations.length > 0 ? "Saved" : "Saved Locations"}</span>
                    </Link>
                  </div>
                )}

                {/* Bordered Mode Switcher */}
                <div className="grid grid-cols-2 gap-[9px] rounded-[12px] border border-[#E0E5E9] bg-[#FEFFFF] p-[4px]">
                  <button
                    type="button"
                    onClick={() => {
                      setOverviewMode(false);
                      setMode("free_drive");
                    }}
                    className={`h-[42px] rounded-[12px] px-[12px] text-[12px] font-bold transition-colors ${
                      mode === "free_drive"
                        ? "bg-[#37BD6B] text-[#FEFFFF]"
                        : "text-[#1C1C1E]"
                    }`}
                  >
                    {isEn ? "Free Drive" : "Bebas"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("route")}
                    className={`h-[42px] rounded-[12px] px-[12px] text-[12px] font-bold transition-colors ${
                      mode === "route"
                        ? "bg-[#37BD6B] text-[#FEFFFF]"
                        : "text-[#1C1C1E]"
                    }`}
                  >
                    {isEn ? "Route" : "Rute"}
                  </button>
                </div>

                {/* Planned Route Preview (visible once destination selected in Route mode) */}
                {mode === "route" && confirmedDest && plannedRoute ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <span className="truncate text-xs font-semibold text-[#1C1C1E]">
                        {confirmedDest.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSaveConfirmedDest()}
                        className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                          isLocationSaved(confirmedDest.lat, confirmedDest.lon)
                            ? "border-[#37BD6B]/40 bg-[#37BD6B]/15 text-[#37BD6B]"
                            : "border-[#E0E5E9] bg-[#F3F5F7] text-[#768190] hover:border-[#37BD6B] hover:text-[#1C1C1E]"
                        }`}
                      >
                        <Bookmark
                          className={`h-3.5 w-3.5 ${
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
                            : "Save"}
                        </span>
                      </button>
                    </div>
                    <p className="text-[11px] text-[#768190]">
                      Estimate at {selectedScooter?.maxSpeedKmh ?? 15} km/h
                      {selectedScooter ? ` · ${selectedScooter.brand} ${selectedScooter.model}` : " · default speed"}
                    </p>
                    {routeOptions.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {routeOptions.map((opt, idx) => {
                          const optDist = formatDistance(opt.distanceMeters, settings.distance_unit);
                          const optSec = estimateTripSeconds(opt.distanceMeters, selectedScooter?.maxSpeedKmh);
                          const activeAlt = idx === selectedRouteIdx;
                          return (
                            <button
                              key={`route-opt-${idx}`}
                              type="button"
                              onClick={() => handleSelectAlternative(idx)}
                              aria-pressed={activeAlt}
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                activeAlt
                                  ? "border-[#4285F4] bg-[#4285F4]/10 text-[#1A73E8]"
                                  : "border-[#E0E5E9] bg-white text-[#768190] hover:border-[#4285F4]/50"
                              }`}
                            >
                              <span>{idx === 0 ? (isEn ? "Fastest" : "Utama") : (isEn ? `Alt ${idx}` : `Alt ${idx}`)}</span>
                              <span>·</span>
                              <span className="tabular-nums">{formatDuration(optSec)}</span>
                              <span>({optDist.value} {optDist.unitLabel})</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="grid grid-cols-3 divide-x divide-[#E0E5E9] rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] py-2.5 text-center">
                      <div className="px-2">
                        <p className="text-[11px] uppercase tracking-wider text-[#768190]">
                          Distance
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-[#1C1C1E] tabular-nums">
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
                        <p className="text-[11px] uppercase tracking-wider text-[#768190]">
                          Time
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-[#1C1C1E] tabular-nums">
                          {formatDuration(plannedDurationSeconds)}
                        </p>
                      </div>
                      <div className="px-2">
                        <p className="text-[11px] uppercase tracking-wider text-[#768190]">
                          ETA
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-[#37BD6B] tabular-nums">
                          {plannedEta}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  mode === "route" &&
                  (routingLoading ||
                    (pendingRouteTarget && !tracker.currentPosition)) && (
                    <p className="text-center text-xs font-normal text-[#768190]">
                      {isEn ? "Preparing your route..." : "Menyiapkan rute Anda..."}
                    </p>
                  )
                )}

                {/* Start CTA */}
                <button
                  onClick={handleStart}
                  disabled={
                    mode === "route" &&
                    (!confirmedDest || !plannedRoute || routingLoading)
                  }
                  className="flex h-[42px] w-full items-center justify-center gap-[4px] rounded-[12px] bg-[#37BD6B] px-[24px] py-[10px] text-[12px] font-bold text-[#FEFFFF] transition-opacity active:opacity-90 disabled:opacity-50"
                >
                  <img
                    src="/figma/tracking/icon-start.svg"
                    alt=""
                    width={24}
                    height={24}
                    className="h-6 w-6 shrink-0"
                  />
                  <span>{isEn ? "Start" : "Mulai"}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Real-time Telemetry Strip */}
                <div className="grid grid-cols-3 divide-x divide-[#E0E5E9] rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] py-2.5 text-center">
                  <div className="px-1.5">
                    <p className="text-xs uppercase tracking-wider text-[#768190]">
                      Distance
                    </p>
                    <p className="mt-0.5 text-base text-lg font-bold tabular-nums text-[#37BD6B]">
                      {distFmt.value}{" "}
                      <span className="text-xs">{distFmt.unitLabel}</span>
                    </p>
                  </div>
                  <div className="px-1.5">
                    <p className="text-xs uppercase tracking-wider text-[#768190]">
                      Time
                    </p>
                    <p className="mt-0.5 text-base text-lg font-bold tabular-nums text-[#1C1C1E]">
                      {formatDuration(tracker.activeDurationSeconds)}
                    </p>
                  </div>
                  <div className="px-1.5">
                    <p className="text-xs uppercase tracking-wider text-[#768190]">
                      {isEn ? "Speed" : "Kecepatan"}
                    </p>
                    <p className="mt-0.5 text-base text-lg font-bold tabular-nums text-[#1C1C1E]">
                      {currSpeedFmt.value}{" "}
                      <span className="text-xs text-[#768190]">
                        {currSpeedFmt.unitLabel}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Secondary Telemetry */}
                <div className="flex items-center justify-between px-1 text-xs text-[#768190]">
                  <span>
                    {isEn ? "Avg" : "Rata-rata"}{" "}
                    <strong className="text-[#1C1C1E]">
                      {avgSpeedFmt.value} {avgSpeedFmt.unitLabel}
                    </strong>
                  </span>
                  {tracker.tripType === "route" ? (
                    <span>
                      {isEn ? "Left" : "Sisa"}{" "}
                      <strong className="text-[#1C1C1E]">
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
                      <strong className="text-[#37BD6B]">
                        {formatEtaTime(remainingMetrics.remainingS)}
                      </strong>
                    </span>
                  ) : (
                    <span>
                      {isEn ? "Max" : "Maks"}{" "}
                      <strong className="text-[#1C1C1E]">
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
                      className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E0E5E9] bg-[#E7EAEE] py-2.5 text-sm font-semibold text-[#1C1C1E] hover:border-[#37BD6B]/50"
                    >
                      <Pause className="h-4 w-4" />
                      <span>{isEn ? "Pause" : "Jeda"}</span>
                    </button>
                  ) : (
                    <button
                      onClick={tracker.resumeTracking}
                      className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#37BD6B] py-2.5 text-sm font-semibold text-white hover:bg-[#37BD6B]"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>{isEn ? "Resume" : "Lanjut"}</span>
                    </button>
                  )}

                  <button
                    onClick={() => setShowStopConfirm(true)}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#F06464]/40 bg-[#F06464]/15 py-2.5 text-sm font-semibold text-[#F06464] hover:bg-[#F06464]/25"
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
          <div className="page-gutter fixed inset-0 z-[1200] flex items-center justify-center bg-black/75 py-4">
            <div className="w-full max-w-sm rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-6 space-y-4">
              <h3 className="text-lg font-bold text-[#1C1C1E]">
                {isEn ? "End Trip?" : "Akhiri Perjalanan?"}
              </h3>
              <p className="text-sm text-[#768190]">
                {isEn
                  ? "GPS tracking will stop and your trip will be saved to your history."
                  : "Tracking GPS akan dihentikan dan data perjalanan akan disimpan ke riwayat Anda."}
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  onClick={() => setShowStopConfirm(false)}
                  className="rounded-xl border border-[#E0E5E9] bg-[#E7EAEE] py-2.5 text-sm font-medium text-[#1C1C1E]"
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
          <div className="page-gutter fixed inset-0 z-[1200] flex items-center justify-center bg-black/80 py-4 backdrop-blur-sm">
            <div className="w-full max-w-[354px] space-y-4 rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-4 shadow-2xl">
              <header className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#37BD6B]/15 text-[#37BD6B]">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
                <h3 className="text-lg font-bold leading-6 text-[#1C1C1E]">
                  {isEn ? "Trip Completed" : "Perjalanan Selesai"}
                </h3>
              </header>

              <div className="rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] p-3">
                <p className="text-xs font-medium text-[#768190]">{isEn ? "Distance" : "Jarak"}</p>
                <p className="mt-1 text-2xl font-bold leading-8 text-[#37BD6B] tabular-nums">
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

              <div className="grid grid-cols-3 gap-2">
                <div className="min-w-0 rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] p-3">
                  <p className="truncate text-xs leading-4 text-[#768190]">{isEn ? "Time" : "Waktu"}</p>
                  <p className="mt-1 truncate text-xs font-bold text-[#1C1C1E] tabular-nums">{formatDuration(completedSummary.total_duration_seconds)}</p>
                </div>
                <div className="min-w-0 rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] p-3">
                  <p className="truncate text-xs leading-4 text-[#768190]">{isEn ? "Avg Speed" : "Rata-rata"}</p>
                  <p className="mt-1 truncate text-xs font-bold text-[#1C1C1E] tabular-nums">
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
                <div className="min-w-0 rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] p-3">
                  <p className="truncate text-xs leading-4 text-[#768190]">{isEn ? "Max Speed" : "Maks"}</p>
                  <p className="mt-1 truncate text-xs font-bold text-[#1C1C1E] tabular-nums">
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

              <div className="grid grid-cols-2 gap-2 border-t border-[#E0E5E9] pt-3">
                <button
                  onClick={() => setCompletedSummary(null)}
                  className="min-h-11 rounded-xl border border-[#E0E5E9] bg-[#E7EAEE] text-xs font-semibold text-[#1C1C1E]"
                >
                  {isEn ? "Close" : "Tutup"}
                </button>
                <button
                  type="button"
                  onClick={() => setShareSummaryOpen(true)}
                  className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#37BD6B] text-xs font-bold text-white hover:bg-[#37BD6B]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{isEn ? "Share" : "Bagikan"}</span>
                </button>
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
