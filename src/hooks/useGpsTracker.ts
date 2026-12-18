"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  calculateAverageSpeedKmh,
  evaluateGpsSample,
  type GpsSample,
} from "@/lib/geo";
import type {
  GpsAccuracyPreference,
  Trip,
  TripLocation,
  TripStatus,
  TripType,
} from "@/types/database";

export type GpsSignalStatus =
  | "idle"
  | "acquiring"
  | "active"
  | "weak"
  | "lost"
  | "denied"
  | "unsupported";

export interface TrackedPoint {
  latitude: number;
  longitude: number;
  speedKmh: number;
  accuracyM: number;
  recordedAt: string;
}

export interface PersistedTripState {
  tripId: string | null;
  tripType: TripType;
  status: TripStatus;
  startTime: string;
  destinationName: string | null;
  totalDistanceM: number;
  activeDurationSeconds: number;
  maxSpeedKmh: number;
  points: TrackedPoint[];
  lastSample: GpsSample | null;
}

const STORAGE_KEY = "skuterran_active_trip_v1";

interface UseGpsTrackerOptions {
  accuracyPreference?: GpsAccuracyPreference;
  keepScreenActive?: boolean;
  autoSave?: boolean;
}

export function useGpsTracker(options: UseGpsTrackerOptions = {}) {
  const {
    accuracyPreference = "high",
    keepScreenActive = true,
    autoSave = true,
  } = options;

  const maxAccuracyM = accuracyPreference === "high" ? 45 : 85;

  const [status, setStatus] = useState<TripStatus | "idle">("idle");
  const [tripType, setTripType] = useState<TripType>("free_drive");
  const [tripId, setTripId] = useState<string | null>(null);
  const [startTime, setStartTime] = useState<string | null>(null);
  const [destinationName, setDestinationName] = useState<string | null>(null);

  const [currentPosition, setCurrentPosition] = useState<{
    lat: number;
    lon: number;
    accuracyM: number;
  } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsSignalStatus>("idle");
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isBackgroundWarning, setIsBackgroundWarning] = useState(false);

  const [totalDistanceM, setTotalDistanceM] = useState(0);
  const [activeDurationSeconds, setActiveDurationSeconds] = useState(0);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState(0);
  const [maxSpeedKmh, setMaxSpeedKmh] = useState(0);
  const [points, setPoints] = useState<TrackedPoint[]>([]);
  const [recoverableTrip, setRecoverableTrip] =
    useState<PersistedTripState | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const previewWatchIdRef = useRef<number | null>(null);
  const lastSampleRef = useRef<GpsSample | null>(null);
  const statusRef = useRef<TripStatus | "idle">("idle");
  const pointsRef = useRef<TrackedPoint[]>([]);
  const lastSyncedPointIdxRef = useRef<number>(0);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const signalTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  statusRef.current = status;
  pointsRef.current = points;

  const averageSpeedKmh = calculateAverageSpeedKmh(
    totalDistanceM,
    activeDurationSeconds
  );

  // Check for interrupted trip in localStorage on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedTripState;
        if (parsed && (parsed.status === "active" || parsed.status === "paused")) {
          setRecoverableTrip(parsed);
        }
      }
    } catch {
      // Ignore corrupt storage
    }
  }, []);

  // Persist active/paused trip to localStorage
  const persistLocal = useCallback(
    (override?: Partial<PersistedTripState>) => {
      if (!autoSave) return;
      if (statusRef.current !== "active" && statusRef.current !== "paused") {
        return;
      }
      try {
        const state: PersistedTripState = {
          tripId: override?.tripId ?? tripId,
          tripType: override?.tripType ?? tripType,
          status: (override?.status ?? statusRef.current) as TripStatus,
          startTime: override?.startTime ?? startTime ?? new Date().toISOString(),
          destinationName: override?.destinationName ?? destinationName,
          totalDistanceM: override?.totalDistanceM ?? totalDistanceM,
          activeDurationSeconds:
            override?.activeDurationSeconds ?? activeDurationSeconds,
          maxSpeedKmh: override?.maxSpeedKmh ?? maxSpeedKmh,
          points: override?.points ?? pointsRef.current,
          lastSample: override?.lastSample ?? lastSampleRef.current,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Ignore quota errors
      }
    },
    [
      autoSave,
      tripId,
      tripType,
      startTime,
      destinationName,
      totalDistanceM,
      activeDurationSeconds,
      maxSpeedKmh,
    ]
  );

  // Active driving timer (only ticks while status === "active")
  useEffect(() => {
    if (status !== "active") return;
    const interval = setInterval(() => {
      setActiveDurationSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [status]);

  // Warn user if browser tab goes to background during active tracking
  useEffect(() => {
    const handleVisibility = () => {
      if (
        document.visibilityState === "hidden" &&
        statusRef.current === "active"
      ) {
        setIsBackgroundWarning(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  // Screen Wake Lock while active
  useEffect(() => {
    const requestWakeLock = async () => {
      if (
        keepScreenActive &&
        status === "active" &&
        typeof navigator !== "undefined" &&
        "wakeLock" in navigator
      ) {
        try {
          wakeLockRef.current = await navigator.wakeLock.request("screen");
        } catch {
          // Wake lock not supported or denied
        }
      }
    };

    if (status === "active") {
      void requestWakeLock();
    } else if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }

    return () => {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [status, keepScreenActive]);

  // Sync buffered points & trip metrics to Supabase periodically
  const syncProgressToSupabase = useCallback(
    async (
      currentTripId: string,
      distM: number,
      durSec: number,
      avgKmh: number,
      maxKmh: number,
      currentStatus: TripStatus
    ) => {
      if (!isSupabaseConfigured()) return;
      const supabase = createClient();

      // Flush new points
      const allPts = pointsRef.current;
      const startIdx = lastSyncedPointIdxRef.current;
      if (allPts.length > startIdx) {
        const batch: TripLocation[] = allPts.slice(startIdx).map((p) => ({
          trip_id: currentTripId,
          latitude: p.latitude,
          longitude: p.longitude,
          speed_kmh: p.speedKmh,
          accuracy_m: p.accuracyM,
          recorded_at: p.recordedAt,
        }));
        const { error: locErr } = await supabase
          .from("trip_locations")
          .insert(batch);
        if (!locErr) {
          lastSyncedPointIdxRef.current = allPts.length;
        }
      }

      const lastPt = allPts[allPts.length - 1];
      await supabase
        .from("trips")
        .update({
          status: currentStatus,
          total_distance_m: distM,
          total_duration_seconds: durSec,
          average_speed_kmh: avgKmh,
          max_speed_kmh: maxKmh,
          end_latitude: lastPt?.latitude ?? null,
          end_longitude: lastPt?.longitude ?? null,
        })
        .eq("id", currentTripId);
    },
    []
  );

  // Periodic background sync every 15s while active
  useEffect(() => {
    if (status !== "active" || !tripId) return;
    const interval = setInterval(() => {
      persistLocal();
      void syncProgressToSupabase(
        tripId,
        totalDistanceM,
        activeDurationSeconds,
        averageSpeedKmh,
        maxSpeedKmh,
        "active"
      );
    }, 15000);
    return () => clearInterval(interval);
  }, [
    status,
    tripId,
    totalDistanceM,
    activeDurationSeconds,
    averageSpeedKmh,
    maxSpeedKmh,
    persistLocal,
    syncProgressToSupabase,
  ]);

  const clearWatches = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined") {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (previewWatchIdRef.current !== null && typeof navigator !== "undefined") {
      navigator.geolocation.clearWatch(previewWatchIdRef.current);
      previewWatchIdRef.current = null;
    }
    if (signalTimeoutRef.current) {
      clearTimeout(signalTimeoutRef.current);
      signalTimeoutRef.current = null;
    }
  }, []);

  const resetSignalTimeout = useCallback(() => {
    if (signalTimeoutRef.current) clearTimeout(signalTimeoutRef.current);
    signalTimeoutRef.current = setTimeout(() => {
      if (statusRef.current === "active") {
        setGpsStatus("lost");
      }
    }, 15000);
  }, []);

  // Preview GPS position before starting a trip
  const startLocationPreview = useCallback(() => {
    if (statusRef.current === "active" || statusRef.current === "paused") {
      return;
    }
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsStatus("unsupported");
      setGpsError("Browser Anda tidak mendukung Geolocation API.");
      return;
    }
    if (previewWatchIdRef.current !== null) return;

    setGpsStatus("acquiring");
    setGpsError(null);

    previewWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const acc = pos.coords.accuracy ?? 999;
        setCurrentPosition({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracyM: acc,
        });
        setGpsStatus(acc <= maxAccuracyM ? "active" : "weak");
        setGpsError(null);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus("denied");
          setGpsError(
            "Akses lokasi ditolak. Izinkan akses GPS di pengaturan browser Anda."
          );
        } else {
          setGpsStatus("lost");
          setGpsError("Sinyal GPS tidak tersedia saat ini.");
        }
      },
      {
        enableHighAccuracy: accuracyPreference === "high",
        maximumAge: 3000,
        timeout: 12000,
      }
    );
  }, [accuracyPreference, maxAccuracyM]);

  const beginWatch = useCallback(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsStatus("unsupported");
      setGpsError("Browser tidak mendukung GPS.");
      return;
    }

    clearWatches();
    setGpsStatus("acquiring");
    resetSignalTimeout();

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        resetSignalTimeout();
        const acc = pos.coords.accuracy ?? 999;
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;

        setCurrentPosition({ lat, lon, accuracyM: acc });
        setGpsError(null);

        if (acc > maxAccuracyM) {
          setGpsStatus("weak");
        } else {
          setGpsStatus("active");
        }

        // Only accumulate distance/points while active (not paused)
        if (statusRef.current !== "active") return;

        const sample: GpsSample = {
          latitude: lat,
          longitude: lon,
          accuracyM: acc,
          speedMs: pos.coords.speed,
          timestamp: pos.timestamp || Date.now(),
        };

        const evaluation = evaluateGpsSample(
          sample,
          lastSampleRef.current,
          maxAccuracyM
        );

        if (!evaluation.accepted) return;

        lastSampleRef.current = sample;
        setCurrentSpeedKmh(evaluation.speedKmh);
        setMaxSpeedKmh((prev) => Math.max(prev, evaluation.speedKmh));

        if (evaluation.deltaMeters > 0 || pointsRef.current.length === 0) {
          setTotalDistanceM((prev) => prev + evaluation.deltaMeters);
          const newPt: TrackedPoint = {
            latitude: lat,
            longitude: lon,
            speedKmh: evaluation.speedKmh,
            accuracyM: acc,
            recordedAt: new Date(sample.timestamp).toISOString(),
          };
          setPoints((prev) => [...prev, newPt]);
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus("denied");
          setGpsError(
            "Izin GPS ditolak. Aktifkan izin lokasi untuk melanjutkan tracking."
          );
        } else {
          setGpsStatus("lost");
          setGpsError("Sinyal GPS terputus. Mencoba menghubungkan ulang...");
        }
      },
      {
        enableHighAccuracy: accuracyPreference === "high",
        maximumAge: 1000,
        timeout: 12000,
      }
    );
  }, [accuracyPreference, clearWatches, maxAccuracyM, resetSignalTimeout]);

  const startTracking = useCallback(
    async (type: TripType, destName?: string | null) => {
      const nowIso = new Date().toISOString();
      setTripType(type);
      setDestinationName(destName ?? null);
      setStartTime(nowIso);
      setTotalDistanceM(0);
      setActiveDurationSeconds(0);
      setCurrentSpeedKmh(0);
      setMaxSpeedKmh(0);
      setPoints([]);
      lastSampleRef.current = null;
      lastSyncedPointIdxRef.current = 0;
      setIsBackgroundWarning(false);
      setRecoverableTrip(null);

      let createdTripId: string | null = null;
      if (isSupabaseConfigured()) {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          const { data, error } = await supabase
            .from("trips")
            .insert({
              user_id: user.id,
              trip_type: type,
              status: "active",
              start_time: nowIso,
              start_latitude: currentPosition?.lat ?? null,
              start_longitude: currentPosition?.lon ?? null,
              destination_name: destName ?? null,
            })
            .select("id")
            .single();
          if (error) {
            console.error("[SKUTERRAN] Failed to create trip:", error.message);
            setGpsError(`Gagal membuat sesi di database: ${error.message}`);
          } else if (data?.id) {
            createdTripId = data.id;
          }
        }
      }

      setTripId(createdTripId);
      setStatus("active");
      statusRef.current = "active";
      persistLocal({
        tripId: createdTripId,
        tripType: type,
        status: "active",
        startTime: nowIso,
        destinationName: destName ?? null,
        totalDistanceM: 0,
        activeDurationSeconds: 0,
        maxSpeedKmh: 0,
        points: [],
        lastSample: null,
      });

      beginWatch();
    },
    [beginWatch, currentPosition, persistLocal]
  );

  const pauseTracking = useCallback(async () => {
    if (statusRef.current !== "active") return;
    setStatus("paused");
    statusRef.current = "paused";
    setCurrentSpeedKmh(0);
    persistLocal({ status: "paused" });
    if (tripId) {
      await syncProgressToSupabase(
        tripId,
        totalDistanceM,
        activeDurationSeconds,
        averageSpeedKmh,
        maxSpeedKmh,
        "paused"
      );
    }
  }, [
    tripId,
    totalDistanceM,
    activeDurationSeconds,
    averageSpeedKmh,
    maxSpeedKmh,
    persistLocal,
    syncProgressToSupabase,
  ]);

  const resumeTracking = useCallback(async () => {
    if (statusRef.current !== "paused") return;
    // Reset lastSample timestamp gap so resume doesn't compute weird speed
    lastSampleRef.current = null;
    setStatus("active");
    statusRef.current = "active";
    persistLocal({ status: "active" });
    if (tripId) {
      await syncProgressToSupabase(
        tripId,
        totalDistanceM,
        activeDurationSeconds,
        averageSpeedKmh,
        maxSpeedKmh,
        "active"
      );
    }
  }, [
    tripId,
    totalDistanceM,
    activeDurationSeconds,
    averageSpeedKmh,
    maxSpeedKmh,
    persistLocal,
    syncProgressToSupabase,
  ]);

  const stopTracking = useCallback(async (): Promise<{
    trip: Trip | null;
    savedToCloud: boolean;
    errorMessage: string | null;
  }> => {
    clearWatches();
    const endIso = new Date().toISOString();
    const finalAvg = calculateAverageSpeedKmh(
      totalDistanceM,
      activeDurationSeconds
    );
    const pts = pointsRef.current;
    const firstPt = pts[0];
    const lastPt = pts[pts.length - 1];

    setStatus("idle");
    statusRef.current = "idle";
    setCurrentSpeedKmh(0);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }

    let savedTrip: Trip | null = null;
    let savedToCloud = false;
    let errorMessage: string | null = null;

    if (isSupabaseConfigured()) {
      const supabase = createClient();
      const {
        data: { user },
        error: authErr,
      } = await supabase.auth.getUser();

      if (authErr || !user) {
        errorMessage =
          authErr?.message || "Sesi login tidak ditemukan. Silakan login ulang.";
      } else if (tripId) {
        await syncProgressToSupabase(
          tripId,
          totalDistanceM,
          activeDurationSeconds,
          finalAvg,
          maxSpeedKmh,
          "completed"
        );
        const { data, error } = await supabase
          .from("trips")
          .update({
            status: "completed",
            end_time: endIso,
            total_distance_m: totalDistanceM,
            total_duration_seconds: activeDurationSeconds,
            average_speed_kmh: finalAvg,
            max_speed_kmh: maxSpeedKmh,
            start_latitude: firstPt?.latitude ?? currentPosition?.lat ?? null,
            start_longitude: firstPt?.longitude ?? currentPosition?.lon ?? null,
            end_latitude: lastPt?.latitude ?? currentPosition?.lat ?? null,
            end_longitude: lastPt?.longitude ?? currentPosition?.lon ?? null,
          })
          .eq("id", tripId)
          .select("*")
          .single();
        if (error) {
          errorMessage = error.message;
        } else {
          savedTrip = (data as Trip) || null;
          savedToCloud = Boolean(savedTrip);
        }
      } else {
        const { data, error } = await supabase
          .from("trips")
          .insert({
            user_id: user.id,
            trip_type: tripType,
            status: "completed",
            start_time: startTime ?? endIso,
            end_time: endIso,
            total_distance_m: totalDistanceM,
            total_duration_seconds: activeDurationSeconds,
            average_speed_kmh: finalAvg,
            max_speed_kmh: maxSpeedKmh,
            start_latitude: firstPt?.latitude ?? currentPosition?.lat ?? null,
            start_longitude: firstPt?.longitude ?? currentPosition?.lon ?? null,
            end_latitude: lastPt?.latitude ?? currentPosition?.lat ?? null,
            end_longitude: lastPt?.longitude ?? currentPosition?.lon ?? null,
            destination_name: destinationName,
          })
          .select("*")
          .single();
        if (error) {
          errorMessage = error.message;
        } else {
          savedTrip = (data as Trip) || null;
          savedToCloud = Boolean(savedTrip);
          if (savedTrip && pts.length > 0) {
            const { error: locErr } = await supabase
              .from("trip_locations")
              .insert(
                pts.map((p) => ({
                  trip_id: savedTrip!.id,
                  latitude: p.latitude,
                  longitude: p.longitude,
                  speed_kmh: p.speedKmh,
                  accuracy_m: p.accuracyM,
                  recorded_at: p.recordedAt,
                }))
              );
            if (locErr) {
              console.error("[SKUTERRAN] Failed to save trip_locations:", locErr.message);
            }
          }
        }
      }
    } else {
      errorMessage = "Supabase belum dikonfigurasi.";
    }

    if (!savedTrip) {
      savedTrip = {
        id: tripId || `local-${Date.now()}`,
        user_id: "local",
        trip_type: tripType,
        status: "completed",
        start_time: startTime ?? endIso,
        end_time: endIso,
        total_distance_m: totalDistanceM,
        total_duration_seconds: activeDurationSeconds,
        average_speed_kmh: finalAvg,
        max_speed_kmh: maxSpeedKmh,
        start_latitude: firstPt?.latitude ?? currentPosition?.lat ?? null,
        start_longitude: firstPt?.longitude ?? currentPosition?.lon ?? null,
        end_latitude: lastPt?.latitude ?? currentPosition?.lat ?? null,
        end_longitude: lastPt?.longitude ?? currentPosition?.lon ?? null,
        destination_name: destinationName,
        created_at: startTime ?? endIso,
      };
    }

    return { trip: savedTrip, savedToCloud, errorMessage };
  }, [
    clearWatches,
    totalDistanceM,
    activeDurationSeconds,
    maxSpeedKmh,
    tripId,
    tripType,
    startTime,
    destinationName,
    currentPosition,
    syncProgressToSupabase,
  ]);

  const recoverSession = useCallback(() => {
    if (!recoverableTrip) return;
    setTripId(recoverableTrip.tripId);
    setTripType(recoverableTrip.tripType);
    setStartTime(recoverableTrip.startTime);
    setDestinationName(recoverableTrip.destinationName);
    setTotalDistanceM(recoverableTrip.totalDistanceM);
    setActiveDurationSeconds(recoverableTrip.activeDurationSeconds);
    setMaxSpeedKmh(recoverableTrip.maxSpeedKmh);
    setPoints(recoverableTrip.points);
    lastSampleRef.current = null;
    lastSyncedPointIdxRef.current = 0;
    setStatus("paused");
    statusRef.current = "paused";
    setRecoverableTrip(null);
    beginWatch();
  }, [recoverableTrip, beginWatch]);

  const discardRecoverableSession = useCallback(async () => {
    if (recoverableTrip?.tripId && isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase
        .from("trips")
        .update({ status: "interrupted", end_time: new Date().toISOString() })
        .eq("id", recoverableTrip.tripId);
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    setRecoverableTrip(null);
  }, [recoverableTrip]);

  useEffect(() => {
    return () => {
      clearWatches();
    };
  }, [clearWatches]);

  return {
    status,
    tripType,
    tripId,
    startTime,
    destinationName,
    currentPosition,
    gpsStatus,
    gpsError,
    isBackgroundWarning,
    dismissBackgroundWarning: () => setIsBackgroundWarning(false),
    totalDistanceM,
    activeDurationSeconds,
    currentSpeedKmh,
    averageSpeedKmh,
    maxSpeedKmh,
    points,
    recoverableTrip,
    startLocationPreview,
    startTracking,
    pauseTracking,
    resumeTracking,
    stopTracking,
    recoverSession,
    discardRecoverableSession,
  };
}
