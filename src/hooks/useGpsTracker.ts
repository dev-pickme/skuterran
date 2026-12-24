"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { queueCompletedTrip, uploadCompletedTrip, flushTripOutbox, notifyTripsChanged } from "@/lib/trip-outbox";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  bearingDegrees,
  calculateAverageSpeedKmh,
  computeElapsedActiveSeconds,
  evaluateGpsSample,
  haversineDistanceMeters,
  type GpsSample,
} from "@/lib/geo";
import {
  LOCK_SCREEN_KEEP_ALIVE_EVENT,
  pauseBackgroundKeepAlive,
  readLockScreenKeepAlive,
  startBackgroundKeepAlive,
  stopBackgroundKeepAlive,
} from "@/lib/background-keepalive";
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
  clientPointId?: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  accuracyM: number;
  recordedAt: string;
}

export interface PersistedTripState {
  userId?: string;
  lastSyncedPointIdx?: number;
  tripId: string | null;
  tripType: TripType;
  status: TripStatus;
  startTime: string;
  destinationName: string | null;
  totalDistanceM: number;
  activeDurationSeconds: number;
  accumulatedActiveMs?: number;
  activeSegmentStartedAtMs?: number | null;
  lastPersistedAtMs?: number;
  maxSpeedKmh: number;
  points: TrackedPoint[];
  lastSample: GpsSample | null;
}

const STORAGE_KEY = "skuterran_active_trip_v1";

function resolveGpsFix(
  pos: GeolocationPosition,
  maxAccuracyM: number,
  prevFixRef: React.MutableRefObject<{ lat: number; lon: number; heading: number | null } | null>,
  requireGoodAccuracy = false
): { lat: number; lon: number; accuracyM: number; heading: number | null; speedKmh: number } {
  const acc = pos.coords.accuracy ?? 999;
  const lat = pos.coords.latitude;
  const lon = pos.coords.longitude;
  const speedKmh =
    typeof pos.coords.speed === "number" && Number.isFinite(pos.coords.speed) && pos.coords.speed >= 0
      ? Math.min(pos.coords.speed * 3.6, 100)
      : 0;
  let heading: number | null =
    typeof pos.coords.heading === "number" &&
    Number.isFinite(pos.coords.heading) &&
    pos.coords.heading >= 0 &&
    speedKmh >= 2.5
      ? pos.coords.heading % 360
      : prevFixRef.current?.heading ?? null;

  const prev = prevFixRef.current;
  if (!prev) {
    prevFixRef.current = { lat, lon, heading };
  } else if (
    haversineDistanceMeters(prev.lat, prev.lon, lat, lon) >= 3 &&
    (!requireGoodAccuracy || acc <= maxAccuracyM)
  ) {
    if (
      pos.coords.heading === null ||
      !Number.isFinite(pos.coords.heading) ||
      speedKmh < 2.5
    ) {
      heading = bearingDegrees(prev.lat, prev.lon, lat, lon);
    }
    prevFixRef.current = { lat, lon, heading };
  }

  return { lat, lon, accuracyM: acc, heading, speedKmh };
}

interface UseGpsTrackerOptions {
  accuracyPreference?: GpsAccuracyPreference;
  keepScreenActive?: boolean;
}

export function useGpsTracker(options: UseGpsTrackerOptions = {}) {
  const {
    accuracyPreference = "high",
    keepScreenActive = true,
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
    heading?: number | null;
    speedKmh?: number;
  } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsSignalStatus>("idle");
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isBackgroundWarning, setIsBackgroundWarning] = useState(false);
  const [wakeLockUnavailable, setWakeLockUnavailable] = useState(false);
  const [lockKeepAliveEnabled, setLockKeepAliveEnabled] = useState<boolean>(true);
  const [lockKeepAliveActive, setLockKeepAliveActive] = useState(false);

  const [totalDistanceM, setTotalDistanceM] = useState(0);
  const [activeDurationSeconds, setActiveDurationSeconds] = useState(0);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState(0);
  const [maxSpeedKmh, setMaxSpeedKmh] = useState(0);
  const [points, setPoints] = useState<TrackedPoint[]>([]);
  const [recoverableTrip, setRecoverableTrip] =
    useState<PersistedTripState | null>(null);

  const [isOnline, setIsOnline] = useState(true);
  const userIdRef = useRef<string | undefined>(undefined);
  const syncLockRef = useRef<Promise<void>>(Promise.resolve());
  const watchIdRef = useRef<number | null>(null);
  const previewWatchIdRef = useRef<number | null>(null);
  const lastSampleRef = useRef<GpsSample | null>(null);
  const lastCourseFixRef = useRef<{ lat: number; lon: number; heading: number | null } | null>(null);
  const statusRef = useRef<TripStatus | "idle">("idle");
  const pointsRef = useRef<TrackedPoint[]>([]);
  const lastSyncedPointIdxRef = useRef<number>(0);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const signalTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const accumulatedActiveMsRef = useRef<number>(0);
  const activeSegmentStartedAtMsRef = useRef<number | null>(null);
  const totalDistanceMRef = useRef<number>(0);
  const maxSpeedKmhRef = useRef<number>(0);
  const lockKeepAliveActiveRef = useRef<boolean>(false);
  const pauseCallbackRef = useRef<() => void>(() => {});
  const resumeCallbackRef = useRef<() => void>(() => {});

  statusRef.current = status;
  pointsRef.current = points;
  lockKeepAliveActiveRef.current = lockKeepAliveActive;

  const computeCurrentElapsedSeconds = useCallback((nowMs = Date.now()) => {
    return computeElapsedActiveSeconds(
      accumulatedActiveMsRef.current,
      activeSegmentStartedAtMsRef.current,
      statusRef.current === "active",
      nowMs
    );
  }, []);

  const averageSpeedKmh = calculateAverageSpeedKmh(
    totalDistanceM,
    activeDurationSeconds
  );

  // Sync Lock-Screen Keep-Alive preference
  useEffect(() => {
    const syncPreference = () => {
      const enabled = readLockScreenKeepAlive();
      setLockKeepAliveEnabled(enabled);
      if (!enabled) {
        stopBackgroundKeepAlive();
        setLockKeepAliveActive(false);
      } else if (statusRef.current === "active") {
        void startBackgroundKeepAlive({
          onPlay: () => resumeCallbackRef.current(),
          onPause: () => pauseCallbackRef.current(),
        }).then(setLockKeepAliveActive);
      }
    };
    syncPreference();
    window.addEventListener(LOCK_SCREEN_KEEP_ALIVE_EVENT, syncPreference);
    return () => {
      window.removeEventListener(LOCK_SCREEN_KEEP_ALIVE_EVENT, syncPreference);
    };
  }, []);

  // Check for interrupted trip in localStorage on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedTripState;
        if (parsed && (parsed.status === "active" || parsed.status === "paused")) {
          const baseAccumulatedMs =
            typeof parsed.accumulatedActiveMs === "number"
              ? parsed.accumulatedActiveMs
              : (Number(parsed.activeDurationSeconds) || 0) * 1000;
          const persistedEndMs = parsed.lastPersistedAtMs ?? Date.now();
          const reconciledAccumulatedMs =
            parsed.status === "active" &&
            typeof parsed.activeSegmentStartedAtMs === "number" &&
            persistedEndMs > parsed.activeSegmentStartedAtMs
              ? baseAccumulatedMs + (persistedEndMs - parsed.activeSegmentStartedAtMs)
              : baseAccumulatedMs;
          const reconciledSeconds = Math.max(
            parsed.activeDurationSeconds || 0,
            Math.floor(reconciledAccumulatedMs / 1000)
          );
          setRecoverableTrip({
            ...parsed,
            accumulatedActiveMs: reconciledAccumulatedMs,
            activeDurationSeconds: reconciledSeconds,
          });
        }
      }
    } catch {
      // Ignore corrupt storage
    }
  }, []);

  // Persist active/paused trip to localStorage
  const persistLocal = useCallback(
    (override?: Partial<PersistedTripState>) => {
      // Always keep the active route log locally for recovery.
      if (statusRef.current !== "active" && statusRef.current !== "paused") {
        return;
      }
      try {
        const nowMs = Date.now();
        const elapsedSeconds =
          override?.activeDurationSeconds ?? computeCurrentElapsedSeconds(nowMs);
        const state: PersistedTripState = {
          userId: userIdRef.current,
          lastSyncedPointIdx: lastSyncedPointIdxRef.current,
          tripId: override && "tripId" in override ? override.tripId! : tripId,
          tripType: override?.tripType ?? tripType,
          status: (override?.status ?? statusRef.current) as TripStatus,
          startTime: override?.startTime ?? startTime ?? new Date(nowMs).toISOString(),
          destinationName: override && "destinationName" in override ? override.destinationName! : destinationName,
          totalDistanceM: override?.totalDistanceM ?? totalDistanceMRef.current,
          activeDurationSeconds: elapsedSeconds,
          accumulatedActiveMs:
            override?.accumulatedActiveMs ?? accumulatedActiveMsRef.current,
          activeSegmentStartedAtMs:
            override && "activeSegmentStartedAtMs" in override
              ? override.activeSegmentStartedAtMs
              : activeSegmentStartedAtMsRef.current,
          lastPersistedAtMs: nowMs,
          maxSpeedKmh: override?.maxSpeedKmh ?? maxSpeedKmhRef.current,
          points: override?.points ?? pointsRef.current,
          lastSample: override && "lastSample" in override ? override.lastSample! : lastSampleRef.current,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        notifyTripsChanged();
      } catch {
        setGpsError("Penyimpanan log lokal penuh atau tidak tersedia. Jangan tutup halaman perjalanan.");
      }
    },
    [computeCurrentElapsedSeconds, tripId, tripType, startTime, destinationName]
  );

  // Active driving timer using wall-clock timestamps so duration catches up after screen lock
  useEffect(() => {
    if (status !== "active") return;
    setActiveDurationSeconds(computeCurrentElapsedSeconds());
    const interval = setInterval(() => {
      setActiveDurationSeconds(computeCurrentElapsedSeconds());
    }, 1000);
    return () => clearInterval(interval);
  }, [status, computeCurrentElapsedSeconds]);

  // Keep the screen awake while riding and reacquire the lock when the app
  // returns to the foreground (the browser releases it when hidden).
  useEffect(() => {
    if (status !== "active" || !keepScreenActive) {
      if (wakeLockRef.current) void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
      setWakeLockUnavailable(false);
      return;
    }

    let disposed = false;
    let requesting = false;
    const releaseCurrent = () => {
      const lock = wakeLockRef.current;
      wakeLockRef.current = null;
      if (lock && !lock.released) void lock.release().catch(() => {});
    };
    const requestWakeLock = async () => {
      if (disposed || requesting || document.visibilityState !== "visible") return;
      if (!("wakeLock" in navigator)) {
        setWakeLockUnavailable(true);
        return;
      }
      if (wakeLockRef.current && !wakeLockRef.current.released) return;
      requesting = true;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (disposed) {
          void lock.release().catch(() => {});
          return;
        }
        wakeLockRef.current = lock;
        setWakeLockUnavailable(false);
        lock.addEventListener("release", () => {
          if (wakeLockRef.current === lock) wakeLockRef.current = null;
        }, { once: true });
      } catch {
        setWakeLockUnavailable(true);
      } finally {
        requesting = false;
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void requestWakeLock();
      else releaseCurrent();
    };

    void requestWakeLock();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      releaseCurrent();
    };
  }, [status, keepScreenActive]);

  const tripMetadataRef = useRef({ tripType, startTime, destinationName });
  tripMetadataRef.current = { tripType, startTime, destinationName };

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
      if (!isSupabaseConfigured() || !navigator.onLine) return;
      const previous = syncLockRef.current;
      let release!: () => void;
      syncLockRef.current = new Promise<void>((resolve) => { release = resolve; });
      await previous;
      try {
      if (statusRef.current !== "active" && statusRef.current !== "paused") return;
      const supabase = createClient();

      const allPts = pointsRef.current;
      const metadata = tripMetadataRef.current;
      if (!userIdRef.current || !metadata.startTime) return;
      const { error: tripError } = await supabase.from("trips").upsert({
        id: currentTripId,
        user_id: userIdRef.current,
        trip_type: metadata.tripType,
        start_time: metadata.startTime,
        destination_name: metadata.destinationName,
        status: currentStatus,
        start_latitude: allPts[0]?.latitude ?? null,
        start_longitude: allPts[0]?.longitude ?? null,
      }, { onConflict: "id" });
      if (tripError) return;
      // Flush new points
      const startIdx = lastSyncedPointIdxRef.current;
      if (allPts.length > startIdx) {
        const batch: TripLocation[] = allPts.slice(startIdx).map((p) => ({
          client_point_id: p.clientPointId,
          trip_id: currentTripId,
          latitude: p.latitude,
          longitude: p.longitude,
          speed_kmh: p.speedKmh,
          accuracy_m: p.accuracyM,
          recorded_at: p.recordedAt,
        }));
        const { error: locErr } = await supabase
          .from("trip_locations")
          .upsert(batch, { onConflict: "client_point_id", ignoreDuplicates: true });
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
      } catch {
        // The local log is retained and retried when connectivity returns.
      } finally {
        release();
      }
    },
    []
  );

  // Read the latest metrics without resetting the interval on every timer tick.
  const syncLatestRef = useRef(() => {});
  syncLatestRef.current = () => {
    persistLocal();
    void flushTripOutbox();
    const currentDistM = totalDistanceMRef.current;
    const currentDurSec = computeCurrentElapsedSeconds();
    const currentMaxKmh = maxSpeedKmhRef.current;
    const currentAvgKmh = calculateAverageSpeedKmh(currentDistM, currentDurSec);
    if (tripId && (statusRef.current === "active" || statusRef.current === "paused")) {
      void syncProgressToSupabase(
        tripId,
        currentDistM,
        currentDurSec,
        currentAvgKmh,
        currentMaxKmh,
        statusRef.current
      );
    }
  };
  useEffect(() => {
    const online = () => { setIsOnline(true); syncLatestRef.current(); };
    const offline = () => { setIsOnline(false); syncLatestRef.current(); };
    const pageLeaving = () => syncLatestRef.current();
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "TRIP_SYNC_REQUEST") {
        syncLatestRef.current();
      }
    };
    setIsOnline(navigator.onLine);
    void flushTripOutbox();
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    window.addEventListener("pagehide", pageLeaving);
    window.addEventListener("beforeunload", pageLeaving);
    document.addEventListener("freeze", pageLeaving);
    navigator.serviceWorker?.addEventListener("message", onSwMessage);
    const interval = setInterval(() => syncLatestRef.current(), 15000);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      window.removeEventListener("pagehide", pageLeaving);
      window.removeEventListener("beforeunload", pageLeaving);
      document.removeEventListener("freeze", pageLeaving);
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
    };
  }, [computeCurrentElapsedSeconds]);
  useEffect(() => {
    if (status === "active" || status === "paused") persistLocal();
  }, [points, status, persistLocal]);

  useEffect(() => {
    if (tripId) syncLatestRef.current();
  }, [tripId]);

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
    }, 20000);
  }, []);

  const handleIncomingPosition = useCallback(
    (pos: GeolocationPosition) => {
      resetSignalTimeout();
      const fix = resolveGpsFix(pos, maxAccuracyM, lastCourseFixRef, true);
      const { lat, lon, accuracyM: acc } = fix;

      setCurrentPosition(fix);
      setGpsError(null);
      setGpsStatus(acc > maxAccuracyM ? "weak" : "active");

      // Only accumulate distance/points while active (not paused)
      if (statusRef.current !== "active") return;

      // Catch up wall-clock elapsed time on every GPS sample (crucial after lock sleep)
      setActiveDurationSeconds(computeCurrentElapsedSeconds(pos.timestamp || Date.now()));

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
      maxSpeedKmhRef.current = Math.max(maxSpeedKmhRef.current, evaluation.speedKmh);
      setMaxSpeedKmh(maxSpeedKmhRef.current);

      if (evaluation.deltaMeters > 0 || pointsRef.current.length === 0) {
        totalDistanceMRef.current += evaluation.deltaMeters;
        setTotalDistanceM(totalDistanceMRef.current);
        const newPt: TrackedPoint = {
          clientPointId: crypto.randomUUID(),
          latitude: lat,
          longitude: lon,
          speedKmh: evaluation.speedKmh,
          accuracyM: acc,
          recordedAt: new Date(sample.timestamp).toISOString(),
        };
        pointsRef.current = [...pointsRef.current, newPt];
        setPoints(pointsRef.current);
      }
    },
    [computeCurrentElapsedSeconds, maxAccuracyM, resetSignalTimeout]
  );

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
        const fix = resolveGpsFix(pos, maxAccuracyM, lastCourseFixRef, false);
        setCurrentPosition(fix);
        setGpsStatus(fix.accuracyM <= maxAccuracyM ? "active" : "weak");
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
      handleIncomingPosition,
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
        timeout: 15000,
      }
    );
  }, [accuracyPreference, clearWatches, handleIncomingPosition, resetSignalTimeout]);

  // Keep screen-lock continuity & force GPS + timer catch-up immediately on unlock/wake
  useEffect(() => {
    const onHideOrFreeze = () => {
      if (statusRef.current === "active" || statusRef.current === "paused") {
        persistLocal();
      }
      if (statusRef.current === "active" && !lockKeepAliveActiveRef.current) {
        setIsBackgroundWarning(true);
      }
    };

    const onWakeOrVisible = () => {
      if (document.visibilityState === "hidden") {
        onHideOrFreeze();
        return;
      }
      if (statusRef.current !== "active" && statusRef.current !== "paused") {
        return;
      }

      setActiveDurationSeconds(computeCurrentElapsedSeconds());

      if (statusRef.current === "active") {
        setIsBackgroundWarning(false);
        if (readLockScreenKeepAlive()) {
          void startBackgroundKeepAlive({
            onPlay: () => resumeCallbackRef.current(),
            onPause: () => pauseCallbackRef.current(),
          }).then(setLockKeepAliveActive);
        }
        // Refresh watchPosition (mobile OS often drops old watches after lock screen)
        beginWatch();
        if (typeof navigator !== "undefined" && "geolocation" in navigator) {
          navigator.geolocation.getCurrentPosition(
            handleIncomingPosition,
            () => {},
            {
              enableHighAccuracy: accuracyPreference === "high",
              maximumAge: 0,
              timeout: 10000,
            }
          );
        }
      }
      syncLatestRef.current();
    };

    document.addEventListener("visibilitychange", onWakeOrVisible);
    document.addEventListener("resume", onWakeOrVisible);
    document.addEventListener("freeze", onHideOrFreeze);
    window.addEventListener("pageshow", onWakeOrVisible);
    return () => {
      document.removeEventListener("visibilitychange", onWakeOrVisible);
      document.removeEventListener("resume", onWakeOrVisible);
      document.removeEventListener("freeze", onHideOrFreeze);
      window.removeEventListener("pageshow", onWakeOrVisible);
    };
  }, [
    accuracyPreference,
    beginWatch,
    computeCurrentElapsedSeconds,
    handleIncomingPosition,
    persistLocal,
  ]);

  const startTracking = useCallback(
    async (type: TripType, destName?: string | null) => {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      // Trigger silent media keep-alive synchronously inside the user Start tap
      // so mobile browsers preserve background priority when screen locks.
      if (readLockScreenKeepAlive()) {
        void startBackgroundKeepAlive({
          onPlay: () => resumeCallbackRef.current(),
          onPause: () => pauseCallbackRef.current(),
        }).then(setLockKeepAliveActive);
      } else {
        stopBackgroundKeepAlive();
        setLockKeepAliveActive(false);
      }

      accumulatedActiveMsRef.current = 0;
      activeSegmentStartedAtMsRef.current = nowMs;
      totalDistanceMRef.current = 0;
      maxSpeedKmhRef.current = 0;

      setTripType(type);
      setDestinationName(destName ?? null);
      setStartTime(nowIso);
      setTotalDistanceM(0);
      setActiveDurationSeconds(0);
      setCurrentSpeedKmh(0);
      setMaxSpeedKmh(0);
      setPoints([]);
      pointsRef.current = [];
      userIdRef.current = undefined;
      lastSampleRef.current = null;
      lastSyncedPointIdxRef.current = 0;
      setIsBackgroundWarning(false);
      setRecoverableTrip(null);

      const createdTripId = crypto.randomUUID();
      if (isSupabaseConfigured()) {
        try {
          const { data: { session } } = await createClient().auth.getSession();
          userIdRef.current = session?.user.id;
        } catch {
          setGpsError("Sesi akun tidak tersedia; perjalanan tetap direkam lokal.");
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
        accumulatedActiveMs: 0,
        activeSegmentStartedAtMs: nowMs,
        maxSpeedKmh: 0,
        points: [],
        lastSample: null,
      });

      beginWatch();
    },
    [beginWatch, persistLocal]
  );

  const pauseTracking = useCallback(async () => {
    if (statusRef.current !== "active") return;
    const nowMs = Date.now();
    if (activeSegmentStartedAtMsRef.current !== null) {
      accumulatedActiveMsRef.current += Math.max(
        0,
        nowMs - activeSegmentStartedAtMsRef.current
      );
      activeSegmentStartedAtMsRef.current = null;
    }
    const elapsedSec = computeElapsedActiveSeconds(
      accumulatedActiveMsRef.current,
      null,
      false,
      nowMs
    );
    const distM = totalDistanceMRef.current;
    const maxKmh = maxSpeedKmhRef.current;
    const avgKmh = calculateAverageSpeedKmh(distM, elapsedSec);

    pauseBackgroundKeepAlive();
    setLockKeepAliveActive(false);
    setActiveDurationSeconds(elapsedSec);
    setStatus("paused");
    statusRef.current = "paused";
    setCurrentSpeedKmh(0);
    persistLocal({
      status: "paused",
      activeDurationSeconds: elapsedSec,
      accumulatedActiveMs: accumulatedActiveMsRef.current,
      activeSegmentStartedAtMs: null,
    });
    if (tripId) {
      await syncProgressToSupabase(
        tripId,
        distM,
        elapsedSec,
        avgKmh,
        maxKmh,
        "paused"
      );
    }
  }, [tripId, persistLocal, syncProgressToSupabase]);

  const resumeTracking = useCallback(async () => {
    if (statusRef.current !== "paused") return;
    const nowMs = Date.now();
    if (readLockScreenKeepAlive()) {
      void startBackgroundKeepAlive({
        onPlay: () => resumeCallbackRef.current(),
        onPause: () => pauseCallbackRef.current(),
      }).then(setLockKeepAliveActive);
    }

    // Reset lastSample timestamp gap so resume doesn't compute weird speed
    lastSampleRef.current = null;
    activeSegmentStartedAtMsRef.current = nowMs;
    const elapsedSec = computeElapsedActiveSeconds(
      accumulatedActiveMsRef.current,
      nowMs,
      true,
      nowMs
    );
    const distM = totalDistanceMRef.current;
    const maxKmh = maxSpeedKmhRef.current;
    const avgKmh = calculateAverageSpeedKmh(distM, elapsedSec);

    setActiveDurationSeconds(elapsedSec);
    setStatus("active");
    statusRef.current = "active";
    persistLocal({
      status: "active",
      activeDurationSeconds: elapsedSec,
      accumulatedActiveMs: accumulatedActiveMsRef.current,
      activeSegmentStartedAtMs: nowMs,
    });
    beginWatch();
    if (tripId) {
      await syncProgressToSupabase(
        tripId,
        distM,
        elapsedSec,
        avgKmh,
        maxKmh,
        "active"
      );
    }
  }, [beginWatch, tripId, persistLocal, syncProgressToSupabase]);

  pauseCallbackRef.current = () => {
    void pauseTracking();
  };
  resumeCallbackRef.current = () => {
    void resumeTracking();
  };

  const stopTracking = useCallback(async (): Promise<{
    trip: Trip | null;
    savedToCloud: boolean;
    errorMessage: string | null;
  }> => {
    const nowMs = Date.now();
    const finalDurSec = computeCurrentElapsedSeconds(nowMs);
    const finalDistM = totalDistanceMRef.current;
    const finalMaxKmh = maxSpeedKmhRef.current;
    const finalAvg = calculateAverageSpeedKmh(finalDistM, finalDurSec);

    accumulatedActiveMsRef.current = 0;
    activeSegmentStartedAtMsRef.current = null;
    stopBackgroundKeepAlive();
    setLockKeepAliveActive(false);
    clearWatches();
    setActiveDurationSeconds(finalDurSec);

    const endIso = new Date(nowMs).toISOString();
    const pts = pointsRef.current;
    const firstPt = pts[0];
    const lastPt = pts[pts.length - 1];

    const savedTrip: Trip = {
      id: tripId ?? crypto.randomUUID(),
      user_id: userIdRef.current ?? "local",
      trip_type: tripType,
      status: "completed",
      start_time: startTime ?? endIso,
      end_time: endIso,
      total_distance_m: finalDistM,
      total_duration_seconds: finalDurSec,
      average_speed_kmh: finalAvg,
      max_speed_kmh: finalMaxKmh,
      start_latitude: firstPt?.latitude ?? currentPosition?.lat ?? null,
      start_longitude: firstPt?.longitude ?? currentPosition?.lon ?? null,
      end_latitude: lastPt?.latitude ?? currentPosition?.lat ?? null,
      end_longitude: lastPt?.longitude ?? currentPosition?.lon ?? null,
      destination_name: destinationName,
      created_at: startTime ?? endIso,
    };
    const entry = { trip: savedTrip, points: pts };
    let errorMessage: string | null = null;
    try {
      // Durable handoff before clearing the active log or making network requests.
      queueCompletedTrip(entry);
      localStorage.removeItem(STORAGE_KEY);
      notifyTripsChanged();
    } catch {
      errorMessage = "Could not save local log. Device storage is full or unavailable.";
    }
    setStatus("idle");
    statusRef.current = "idle";
    setCurrentSpeedKmh(0);
    setPoints([]);
    // Wait for an in-flight active update so it cannot overwrite completed status.
    await syncLockRef.current;
    pointsRef.current = [];
    const savedToCloud = await uploadCompletedTrip(entry);
    if (!savedToCloud && !errorMessage) {
      errorMessage = "Trip saved locally on device and will sync when back online.";
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => {
            const syncManager = (reg as ServiceWorkerRegistration & {
              sync?: { register: (tag: string) => Promise<void> };
            }).sync;
            return syncManager?.register("skuterran-trip-sync");
          })
          .catch(() => {});
      }
    }
    return { trip: savedTrip, savedToCloud, errorMessage };
  }, [
    clearWatches,
    computeCurrentElapsedSeconds,
    tripId,
    tripType,
    startTime,
    destinationName,
    currentPosition,
  ]);

  const recoverSession = useCallback(() => {
    if (!recoverableTrip) return;
    const restoredAccumulatedMs =
      typeof recoverableTrip.accumulatedActiveMs === "number"
        ? recoverableTrip.accumulatedActiveMs
        : (Number(recoverableTrip.activeDurationSeconds) || 0) * 1000;

    accumulatedActiveMsRef.current = restoredAccumulatedMs;
    activeSegmentStartedAtMsRef.current = null;
    totalDistanceMRef.current = recoverableTrip.totalDistanceM;
    maxSpeedKmhRef.current = recoverableTrip.maxSpeedKmh;

    userIdRef.current = recoverableTrip.userId;
    setTripId(recoverableTrip.tripId);
    setTripType(recoverableTrip.tripType);
    setStartTime(recoverableTrip.startTime);
    setDestinationName(recoverableTrip.destinationName);
    setTotalDistanceM(recoverableTrip.totalDistanceM);
    setActiveDurationSeconds(recoverableTrip.activeDurationSeconds);
    setMaxSpeedKmh(recoverableTrip.maxSpeedKmh);
    const restoredPoints = recoverableTrip.points.map((point) => ({ ...point, clientPointId: point.clientPointId ?? crypto.randomUUID() }));
    pointsRef.current = restoredPoints;
    setPoints(restoredPoints);
    lastSampleRef.current = null;
    lastSyncedPointIdxRef.current = recoverableTrip.lastSyncedPointIdx ?? 0;
    setStatus("paused");
    statusRef.current = "paused";
    setRecoverableTrip(null);
    beginWatch();
  }, [recoverableTrip, beginWatch]);

  const discardRecoverableSession = useCallback(async () => {
    stopBackgroundKeepAlive();
    setLockKeepAliveActive(false);
    if (recoverableTrip?.tripId && isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase
        .from("trips")
        .update({ status: "interrupted", end_time: new Date().toISOString() })
        .eq("id", recoverableTrip.tripId);
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
      notifyTripsChanged();
    } catch {
      // Ignore
    }
    setRecoverableTrip(null);
  }, [recoverableTrip]);

  useEffect(() => {
    return () => {
      stopBackgroundKeepAlive();
      clearWatches();
    };
  }, [clearWatches]);

  return {
    status,
    isOnline,
    tripType,
    tripId,
    startTime,
    destinationName,
    currentPosition,
    gpsStatus,
    gpsError,
    isBackgroundWarning,
    wakeLockUnavailable,
    lockKeepAliveEnabled,
    lockKeepAliveActive,
    dismissBackgroundWarning: () => {
      setIsBackgroundWarning(false);
      setWakeLockUnavailable(false);
    },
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
