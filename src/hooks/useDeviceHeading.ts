"use client";

import { useEffect, useState } from "react";

export async function requestHeadingPermission() {
  const orientation = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
    requestPermission?: () => Promise<string>;
  };
  try {
    if (orientation?.requestPermission) await orientation.requestPermission();
  } catch {
    // GPS tracking remains available when compass permission is denied.
  }
}

export function useDeviceHeading() {
  const [heading, setHeading] = useState<number | null>(null);
  useEffect(() => {
    const update = (event: DeviceOrientationEvent) => {
      const compass = (event as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
      const value = compass ?? (event.absolute && event.alpha !== null ? 360 - event.alpha : null);
      if (value === null || !Number.isFinite(value)) return;
      const screenAngle = window.screen.orientation?.angle ?? 0;
      setHeading((value + screenAngle + 360) % 360);
    };
    window.addEventListener("deviceorientationabsolute", update as EventListener);
    window.addEventListener("deviceorientation", update);
    return () => {
      window.removeEventListener("deviceorientationabsolute", update as EventListener);
      window.removeEventListener("deviceorientation", update);
    };
  }, []);
  return heading;
}
