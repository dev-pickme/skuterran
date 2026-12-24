"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Navigation, ChevronRight } from "lucide-react";
import { useGpsTracker } from "@/hooks/useGpsTracker";
import { useUserSettings } from "@/hooks/useUserSettings";
import { formatDistance, formatDuration, formatSpeed } from "@/lib/geo";
import { updateBackgroundKeepAliveMetadata } from "@/lib/background-keepalive";
import type { OSRMRoute, TripType } from "@/types/database";

type GpsTrackerReturn = ReturnType<typeof useGpsTracker>;

interface ConfirmedDestination {
  lat: number;
  lon: number;
  name: string;
}

interface TrackingContextValue {
  tracker: GpsTrackerReturn;
  mode: TripType;
  setMode: React.Dispatch<React.SetStateAction<TripType>>;
  confirmedDest: ConfirmedDestination | null;
  setConfirmedDest: React.Dispatch<
    React.SetStateAction<ConfirmedDestination | null>
  >;
  plannedRoute: OSRMRoute | null;
  setPlannedRoute: React.Dispatch<React.SetStateAction<OSRMRoute | null>>;
  pendingRouteTarget: ConfirmedDestination | null;
  setPendingRouteTarget: React.Dispatch<
    React.SetStateAction<ConfirmedDestination | null>
  >;
}

const TrackingContext = createContext<TrackingContextValue | null>(null);

export function useTracking() {
  const ctx = useContext(TrackingContext);
  if (!ctx) {
    throw new Error("useTracking must be used within TrackingProvider");
  }
  return ctx;
}

export function TrackingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { settings } = useUserSettings();

  const tracker = useGpsTracker({
    accuracyPreference: settings.gps_accuracy_preference,
    keepScreenActive: settings.keep_screen_active,
  });

  const [mode, setMode] = useState<TripType>("free_drive");
  const [confirmedDest, setConfirmedDest] =
    useState<ConfirmedDestination | null>(null);
  const [plannedRoute, setPlannedRoute] = useState<OSRMRoute | null>(null);
  const [pendingRouteTarget, setPendingRouteTarget] =
    useState<ConfirmedDestination | null>(null);

  const isTracking =
    tracker.status === "active" || tracker.status === "paused";
  const showBackgroundBanner = isTracking && pathname !== "/tracking";

  const distFmt = formatDistance(
    tracker.totalDistanceM,
    settings.distance_unit
  );
  const speedFmt = formatSpeed(tracker.currentSpeedKmh, settings.speed_unit);

  // Reflect live tracking status in browser tab title and Lock-Screen Media Session
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (tracker.status === "active") {
      document.title = `● ${distFmt.value} ${distFmt.unitLabel} • SKUTERRAN`;
    } else if (tracker.status === "paused") {
      document.title = `❚❚ ${distFmt.value} ${distFmt.unitLabel} • SKUTERRAN`;
    } else {
      document.title = "SKUTERRAN — E-Scooter Kick GPS Tracker";
    }

    if (
      tracker.lockKeepAliveActive &&
      (tracker.status === "active" || tracker.status === "paused")
    ) {
      const rideLabel =
        tracker.tripType === "route" && tracker.destinationName
          ? tracker.destinationName
          : "Free Drive";
      const statusSuffix =
        tracker.status === "active" ? "Riding" : "Paused";
      updateBackgroundKeepAliveMetadata({
        title: `${rideLabel} · ${statusSuffix}`,
        subtitle: `${distFmt.value} ${distFmt.unitLabel} • ${formatDuration(
          tracker.activeDurationSeconds
        )} • ${speedFmt.value} ${speedFmt.unitLabel}`,
        isActive: tracker.status === "active",
      });
    }
  }, [
    tracker.status,
    tracker.lockKeepAliveActive,
    tracker.tripType,
    tracker.destinationName,
    tracker.activeDurationSeconds,
    distFmt.value,
    distFmt.unitLabel,
    speedFmt.value,
    speedFmt.unitLabel,
  ]);

  return (
    <TrackingContext.Provider
      value={{
        tracker,
        mode,
        setMode,
        confirmedDest,
        setConfirmedDest,
        plannedRoute,
        setPlannedRoute,
        pendingRouteTarget,
        setPendingRouteTarget,
      }}
    >
      {children}

      {/* Running Background Tracking Notification */}
      {showBackgroundBanner && (
        <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+24px)] z-[1150] mx-auto flex w-full max-w-[402px] justify-center px-[var(--page-gutter)]">
          <Link
            href="/tracking"
            className="pointer-events-auto flex w-full items-center justify-between gap-3 rounded-2xl border border-[#37BD6B]/50 bg-[#FAFAFA]/95 px-3.5 py-2.5 shadow-[0_12px_30px_rgba(0,0,0,0.45)] backdrop-blur-md transition-colors hover:border-[#37BD6B]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="relative flex h-3 w-3 shrink-0 items-center justify-center">
                {tracker.status === "active" && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#37BD6B] opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                    tracker.status === "active"
                      ? "bg-[#37BD6B]"
                      : "bg-amber-400"
                  }`}
                />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#1C1C1E]">
                  {settings.language === "en"
                    ? tracker.status === "active"
                      ? "Riding Now"
                      : "Tracking Paused"
                    : tracker.status === "active"
                      ? "Sedang Berkendara"
                      : "Pelacakan Dijeda"}
                </p>
                <p className="truncate text-xs tabular-nums text-[#768190]">
                  <span className="font-semibold text-[#37BD6B]">
                    {distFmt.value} {distFmt.unitLabel}
                  </span>{" "}
                  • {formatDuration(tracker.activeDurationSeconds)} •{" "}
                  {speedFmt.value} {speedFmt.unitLabel}
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#37BD6B] px-2.5 py-1.5 text-xs font-bold text-white">
              <Navigation className="h-3 w-3" />
              <span>{settings.language === "en" ? "Open" : "Buka"}</span>
              <ChevronRight className="h-3 w-3" />
            </span>
          </Link>
        </div>
      )}
    </TrackingContext.Provider>
  );
}
