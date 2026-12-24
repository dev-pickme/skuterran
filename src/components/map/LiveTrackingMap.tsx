"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Map,
  Marker,
  Popup,
  LngLatBounds,
  getVersion,
  setWorkerUrl,
  type GeoJSONSource,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { NAVIGATION_MAP_STYLE, applyNavigationMapStyle } from "@/lib/map-style";
import { shortestAngleDelta } from "@/lib/geo";

setWorkerUrl(`/maplibre/${getVersion()}/maplibre-gl-worker.mjs`);

interface LiveTrackingMapProps {
  currentPosition: { lat: number; lon: number; accuracyM: number } | null;
  destination: { lat: number; lon: number; name: string } | null;
  plannedRouteCoords: [number, number][];
  traveledRouteCoords?: [number, number][];
  alternativeRoutes?: Array<{ index: number; coordinates: [number, number][] }>;
  recordedPoints: Array<{ latitude: number; longitude: number }>;
  followUser: boolean;
  overviewMode?: boolean;
  recenterRequest?: number;
  heading: number | null;
  isDriving: boolean;
  allowTapDestination?: boolean;
  onUserPan?: () => void;
  onRecenter: () => void;
  onMapTap?: (lat: number, lon: number) => void;
  onSelectAlternative?: (index: number) => void;
}

const EMPTY: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

function lineData(coordinates: number[][]): GeoJSON.FeatureCollection {
  return coordinates.length < 2
    ? EMPTY
    : {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {},
            geometry: { type: "LineString", coordinates },
          },
        ],
      };
}

function accuracyData(lat: number, lon: number, radiusM: number): GeoJSON.FeatureCollection {
  const coordinates = Array.from({ length: 65 }, (_, i) => {
    const angle = (i * Math.PI) / 32;
    return [
      lon +
        (Math.cos(angle) * radiusM) /
          (111320 * Math.max(0.01, Math.cos((lat * Math.PI) / 180))),
      lat + (Math.sin(angle) * radiusM) / 111320,
    ];
  });
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: { type: "Polygon", coordinates: [coordinates] },
      },
    ],
  };
}

function fitRouteBounds(map: Map, coords: [number, number][]) {
  if (coords.length < 2) return;
  const bounds = new LngLatBounds();
  for (const [lat, lon] of coords) {
    bounds.extend([lon, lat]);
  }
  const height = map.getCanvas().clientHeight || 640;
  map.fitBounds(bounds, {
    padding: {
      top: Math.min(180, height * 0.2),
      right: 48,
      bottom: Math.min(320, height * 0.36),
      left: 48,
    },
    pitch: 0,
    bearing: 0,
    duration: 500,
    maxZoom: 17,
  });
}

export default function LiveTrackingMap({
  currentPosition,
  destination,
  plannedRouteCoords,
  traveledRouteCoords = [],
  alternativeRoutes = [],
  recordedPoints,
  followUser,
  overviewMode = false,
  recenterRequest = 0,
  heading,
  isDriving,
  allowTapDestination = false,
  onUserPan,
  onRecenter,
  onMapTap,
  onSelectAlternative,
}: LiveTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<Map | null>(null);
  const userMarkerRef = useRef<Marker | null>(null);
  const destMarkerRef = useRef<Marker | null>(null);

  const panRef = useRef(onUserPan);
  panRef.current = onUserPan;
  const recenterRef = useRef(onRecenter);
  recenterRef.current = onRecenter;
  const mapTapRef = useRef(onMapTap);
  mapTapRef.current = onMapTap;
  const allowTapRef = useRef(allowTapDestination);
  allowTapRef.current = allowTapDestination;
  const selectAltRef = useRef(onSelectAlternative);
  selectAltRef.current = onSelectAlternative;

  const initialPosition = useRef(currentPosition);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState(false);

  const handledRecenterRequest = useRef(0);
  const lastCameraBearingRef = useRef<number | null>(null);
  const lastDrivingRef = useRef(isDriving);
  const lastFittedRouteKeyRef = useRef<string>("");
  const prevOverviewRef = useRef(overviewMode);

  useEffect(() => {
    if (!containerRef.current) return;
    let map: Map;
    try {
      const position = initialPosition.current;
      map = new Map({
        container: containerRef.current,
        style: NAVIGATION_MAP_STYLE,
        center: position ? [position.lon, position.lat] : [106.8456, -6.2088],
        zoom: 16,
        maxZoom: 19.5,
        pitch: 0,
        maxPitch: 60,
        attributionControl: false,
      });
    } catch {
      setMapError(true);
      return;
    }

    mapRef.current = map;
    map.touchZoomRotate.enableRotation();
    map.touchPitch.enable();

    // Pause follow camera on any user-initiated pan, zoom, rotate, or pitch gesture
    const handleUserGesture = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) panRef.current?.();
    };
    map.on("dragstart", handleUserGesture);
    map.on("zoomstart", handleUserGesture);
    map.on("rotatestart", handleUserGesture);
    map.on("pitchstart", handleUserGesture);

    map.on("error", () => {
      if (!map.isStyleLoaded()) setMapError(true);
    });

    map.on("load", () => {
      applyNavigationMapStyle(map);

      for (const id of [
        "accuracy",
        "alternatives",
        "traveled",
        "planned",
        "recorded",
      ]) {
        map.addSource(id, { type: "geojson", data: EMPTY });
      }

      map.addLayer({
        id: "accuracy-fill",
        source: "accuracy",
        type: "fill",
        paint: { "fill-color": "#37BD6B", "fill-opacity": 0.12 },
      });
      map.addLayer({
        id: "accuracy-border",
        source: "accuracy",
        type: "line",
        paint: { "line-color": "#37BD6B", "line-width": 1 },
      });

      // Clickable grey alternative routes (Google Maps preview style)
      map.addLayer({
        id: "alternatives-casing",
        source: "alternatives",
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#FFFFFF", "line-width": 9, "line-opacity": 0.9 },
      });
      map.addLayer({
        id: "alternatives-line",
        source: "alternatives",
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#9AA0A6", "line-width": 5, "line-opacity": 0.95 },
      });

      // Traveled portion of planned route (muted Google Maps blue-grey)
      map.addLayer({
        id: "traveled-casing",
        source: "traveled",
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#FFFFFF", "line-width": 9, "line-opacity": 0.85 },
      });
      map.addLayer({
        id: "traveled-line",
        source: "traveled",
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#A3C2F7", "line-width": 5, "line-opacity": 0.85 },
      });

      // Active remaining planned route (Google Maps blue)
      map.addLayer({
        id: "planned-casing",
        source: "planned",
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#FFFFFF", "line-width": 10, "line-opacity": 0.95 },
      });
      map.addLayer({
        id: "planned-line",
        source: "planned",
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#4285F4", "line-width": 6, "line-opacity": 1 },
      });

      // Live recorded GPS breadcrumb
      map.addLayer({
        id: "recorded-border",
        source: "recorded",
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#0b0d10", "line-width": 7 },
      });
      map.addLayer({
        id: "recorded-line",
        source: "recorded",
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#37BD6B", "line-width": 4 },
      });

      map.on("mouseenter", "alternatives-line", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "alternatives-line", () => {
        map.getCanvas().style.cursor = "";
      });

      // Click either an alternative route or empty map to drop destination pin
      map.on("click", (e) => {
        const altHits = map.queryRenderedFeatures(e.point, {
          layers: ["alternatives-line"],
        });
        if (altHits.length > 0) {
          const idx = Number(altHits[0].properties?.altIndex);
          if (Number.isFinite(idx)) {
            selectAltRef.current?.(idx);
            return;
          }
        }
        if (allowTapRef.current) {
          mapTapRef.current?.(e.lngLat.lat, e.lngLat.lng);
        }
      });

      setMapError(false);
      setReady(true);
    });

    const observer = new ResizeObserver(() => map.resize());
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      userMarkerRef.current?.remove();
      destMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
      userMarkerRef.current = null;
      destMarkerRef.current = null;
      setReady(false);
    };
  }, []);

  // Update user marker, accuracy ring, and smooth Google Maps follow camera
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !currentPosition) return;
    const coordinates: [number, number] = [currentPosition.lon, currentPosition.lat];

    if (!userMarkerRef.current) {
      const element = document.createElement("div");
      element.className = "tracking-user-marker";
      element.style.width = "48px";
      element.style.height = "48px";
      element.style.cursor = "pointer";
      element.setAttribute("role", "button");
      element.setAttribute("tabindex", "0");
      element.setAttribute("aria-label", "Center map on your location");
      element.innerHTML =
        '<div class="tracking-heading"><img class="tracking-view-cone" src="/figma/tracking/view-cone.svg" alt="" width="48" height="64" /><img class="tracking-user-img" src="/figma/tracking/user-marker.png" alt="Your location" width="48" height="48" /></div>';
      const recenterFromMarker = (event: Event) => {
        event.stopPropagation();
        recenterRef.current();
      };
      element.addEventListener("click", recenterFromMarker);
      element.addEventListener("keydown", (event) => {
        if (event instanceof KeyboardEvent && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          recenterFromMarker(event);
        }
      });
      userMarkerRef.current = new Marker({ element, rotationAlignment: "map" })
        .setLngLat(coordinates)
        .addTo(map);
      map.jumpTo({ center: coordinates });
    } else {
      userMarkerRef.current.setLngLat(coordinates);
      if (followUser && !overviewMode) {
        const enteringDrive = isDriving && !lastDrivingRef.current;
        const leavingDrive = !isDriving && lastDrivingRef.current;
        const targetBearing = isDriving
          ? heading ?? map.getBearing()
          : 0;
        const prevBearing = lastCameraBearingRef.current ?? map.getBearing();
        const bearingChanged =
          enteringDrive ||
          leavingDrive ||
          Math.abs(shortestAngleDelta(prevBearing, targetBearing)) >= 4;

        if (bearingChanged) {
          lastCameraBearingRef.current = targetBearing;
        }

        const height = map.getCanvas().clientHeight || 640;
        map.easeTo({
          center: coordinates,
          zoom: enteringDrive
            ? 17.5
            : leavingDrive
              ? 16
              : map.getZoom(),
          bearing: bearingChanged ? targetBearing : map.getBearing(),
          pitch: isDriving ? 45 : 0,
          offset: [0, isDriving ? height * 0.16 : 0],
          duration: 320,
        });
      }
    }

    lastDrivingRef.current = isDriving;

    if (ready) {
      (map.getSource("accuracy") as GeoJSONSource)?.setData(
        accuracyData(currentPosition.lat, currentPosition.lon, currentPosition.accuracyM)
      );
    }
  }, [currentPosition, followUser, overviewMode, isDriving, heading, ready]);

  // Keep user heading cone synced smoothly even while panned or stationary
  useEffect(() => {
    userMarkerRef.current?.setRotation(heading ?? 0);
    userMarkerRef.current
      ?.getElement()
      .querySelector(".tracking-heading")
      ?.classList.toggle("has-heading", heading !== null);
  }, [heading, currentPosition, ready]);

  // Explicit recenter button tap
  useEffect(() => {
    const map = mapRef.current;
    if (
      !map ||
      !ready ||
      !currentPosition ||
      recenterRequest === handledRecenterRequest.current
    ) {
      return;
    }
    handledRecenterRequest.current = recenterRequest;
    const height = map.getCanvas().clientHeight || 640;
    const targetBearing = isDriving && heading !== null ? heading : 0;
    lastCameraBearingRef.current = targetBearing;
    map.easeTo({
      center: [currentPosition.lon, currentPosition.lat],
      zoom: isDriving ? 17.5 : 16.5,
      bearing: targetBearing,
      pitch: isDriving ? 45 : 0,
      offset: [0, isDriving ? height * 0.16 : 0],
      duration: 350,
    });
  }, [recenterRequest, currentPosition, ready, isDriving, heading]);

  // Destination marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    destMarkerRef.current?.remove();
    destMarkerRef.current = null;
    if (destination) {
      destMarkerRef.current = new Marker({ color: "#EA4335" })
        .setLngLat([destination.lon, destination.lat])
        .setPopup(new Popup({ offset: 25 }).setText(destination.name))
        .addTo(map);
    }
  }, [destination, ready]);

  // Render alternative routes, traveled route, and remaining planned route
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    const plannedLonLat = plannedRouteCoords.map(([lat, lon]) => [lon, lat]);
    (map.getSource("planned") as GeoJSONSource)?.setData(lineData(plannedLonLat));

    const traveledLonLat = traveledRouteCoords.map(([lat, lon]) => [lon, lat]);
    (map.getSource("traveled") as GeoJSONSource)?.setData(lineData(traveledLonLat));

    const altCollection: GeoJSON.FeatureCollection =
      alternativeRoutes.length === 0
        ? EMPTY
        : {
            type: "FeatureCollection",
            features: alternativeRoutes
              .filter((alt) => alt.coordinates.length >= 2)
              .map((alt) => ({
                type: "Feature",
                properties: { altIndex: alt.index },
                geometry: {
                  type: "LineString",
                  coordinates: alt.coordinates.map(([lat, lon]) => [lon, lat]),
                },
              })),
          };
    (map.getSource("alternatives") as GeoJSONSource)?.setData(altCollection);

    // Fit full route bounds only when a new preview route appears or overview toggles ON
    const first = plannedRouteCoords[0];
    const last = plannedRouteCoords[plannedRouteCoords.length - 1];
    const routeKey =
      plannedRouteCoords.length > 1 && first && last
        ? `${plannedRouteCoords.length}:${first[0].toFixed(4)},${first[1].toFixed(4)}->${last[0].toFixed(4)},${last[1].toFixed(4)}`
        : "";

    const enteredOverview = overviewMode && !prevOverviewRef.current;
    prevOverviewRef.current = overviewMode;

    if (!routeKey) {
      lastFittedRouteKeyRef.current = "";
      return;
    }

    if (
      (overviewMode && enteredOverview) ||
      (!followUser && !isDriving && routeKey !== lastFittedRouteKeyRef.current)
    ) {
      lastFittedRouteKeyRef.current = routeKey;
      fitRouteBounds(map, plannedRouteCoords);
    }
  }, [
    plannedRouteCoords,
    traveledRouteCoords,
    alternativeRoutes,
    followUser,
    overviewMode,
    isDriving,
    ready,
  ]);

  // Live recorded GPS trail
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource("recorded") as GeoJSONSource)?.setData(
      lineData(recordedPoints.map((p) => [p.longitude, p.latitude]))
    );
  }, [recordedPoints, ready]);

  return (
    <div className="tracking-clean-map relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      {mapError && (
        <div
          role="status"
          className="absolute left-6 bottom-64 z-[500] max-w-64 rounded-xl bg-[#FAFAFA]/95 p-3 text-xs text-[#1C1C1E]"
        >
          Map unavailable. GPS recording can continue. Check your connection and WebGL support.
        </div>
      )}
    </div>
  );
}
