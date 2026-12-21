"use client";

import React, { useEffect, useRef, useState } from "react";
import { Map, Marker, Popup, LngLatBounds, AttributionControl, getVersion, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Plus, Minus, Crosshair } from "lucide-react";
import { NAVIGATION_MAP_STYLE, applyNavigationMapStyle } from "@/lib/map-style";

setWorkerUrl(`/maplibre/${getVersion()}/maplibre-gl-worker.mjs`);

interface LiveTrackingMapProps {
  currentPosition: { lat: number; lon: number; accuracyM: number } | null;
  destination: { lat: number; lon: number; name: string } | null;
  plannedRouteCoords: [number, number][];
  recordedPoints: Array<{ latitude: number; longitude: number }>;
  followUser: boolean;
  recenterRequest?: number;
  heading: number | null;
  isDriving: boolean;
  shiftControlsDown?: boolean;
  onUserPan?: () => void;
  onRecenter: () => void;
}

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
function lineData(coordinates: number[][]): GeoJSON.FeatureCollection {
  return coordinates.length < 2 ? EMPTY : {
    type: "FeatureCollection", features: [{ type: "Feature", properties: {},
      geometry: { type: "LineString", coordinates } }],
  };
}
function accuracyData(lat: number, lon: number, radiusM: number): GeoJSON.FeatureCollection {
  const coordinates = Array.from({ length: 65 }, (_, i) => {
    const angle = i * Math.PI / 32;
    return [lon + Math.cos(angle) * radiusM / (111320 * Math.max(0.01, Math.cos(lat * Math.PI / 180))),
      lat + Math.sin(angle) * radiusM / 111320];
  });
  return { type: "FeatureCollection", features: [{ type: "Feature", properties: {},
    geometry: { type: "Polygon", coordinates: [coordinates] } }] };
}

export default function LiveTrackingMap({
  currentPosition, destination, plannedRouteCoords, recordedPoints, followUser, recenterRequest = 0,
  heading, isDriving, shiftControlsDown = false, onUserPan, onRecenter,
}: LiveTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<Map | null>(null);
  const userMarkerRef = useRef<Marker | null>(null);
  const destMarkerRef = useRef<Marker | null>(null);
  const panRef = useRef(onUserPan);
  panRef.current = onUserPan;
  const initialPosition = useRef(currentPosition);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const handledRecenterRequest = useRef(0);

  useEffect(() => {
    if (!containerRef.current) return;
    let map: Map;
    try {
      const position = initialPosition.current;
      map = new Map({
        container: containerRef.current,
        style: NAVIGATION_MAP_STYLE,
        center: position ? [position.lon, position.lat] : [106.8456, -6.2088],
        zoom: 16, maxZoom: 19, pitch: 0, maxPitch: 0,
        attributionControl: false,
      });
    } catch {
      setMapError(true);
      return;
    }
    map.addControl(new AttributionControl({ compact: true }), "top-left");
    mapRef.current = map;
    map.touchZoomRotate.enableRotation();
    map.on("dragstart", () => panRef.current?.());
    map.on("error", () => { if (!map.isStyleLoaded()) setMapError(true); });
    map.on("load", () => {
      applyNavigationMapStyle(map);
      for (const id of ["accuracy", "planned", "recorded"]) {
        map.addSource(id, { type: "geojson", data: EMPTY });
      }
      map.addLayer({ id: "accuracy-fill", source: "accuracy", type: "fill",
        paint: { "fill-color": "#b6ff29", "fill-opacity": 0.12 } });
      map.addLayer({ id: "accuracy-border", source: "accuracy", type: "line",
        paint: { "line-color": "#b6ff29", "line-width": 1 } });
      map.addLayer({ id: "planned-line", source: "planned", type: "line",
        paint: { "line-color": "#3b82f6", "line-width": 5, "line-dasharray": [2, 1.5] } });
      map.addLayer({ id: "recorded-border", source: "recorded", type: "line",
        paint: { "line-color": "#0b0d10", "line-width": 7 } });
      map.addLayer({ id: "recorded-line", source: "recorded", type: "line",
        paint: { "line-color": "#B6FF29", "line-width": 4 } });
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

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !currentPosition) return;
    const coordinates: [number, number] = [currentPosition.lon, currentPosition.lat];
    if (!userMarkerRef.current) {
      const element = document.createElement("div");
      element.className = "tracking-user-marker";
      element.style.width = "48px";
      element.style.height = "64px";
      element.innerHTML = '<div class="tracking-heading"><span class="tracking-view-cone"></span><img src="/user-marker.png" alt="Your location" width="48" height="64" /></div>';
      userMarkerRef.current = new Marker({ element, rotationAlignment: "map" })
        .setLngLat(coordinates).addTo(map);
      map.jumpTo({ center: coordinates });
    } else {
      userMarkerRef.current.setLngLat(coordinates);
      if (followUser || isDriving) map.easeTo({ center: coordinates, duration: 300 });
    }
    if (ready) (map.getSource("accuracy") as GeoJSONSource)?.setData(
      accuracyData(currentPosition.lat, currentPosition.lon, currentPosition.accuracyM));
  }, [currentPosition, followUser, isDriving, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !currentPosition || recenterRequest === handledRecenterRequest.current) return;
    handledRecenterRequest.current = recenterRequest;
    map.easeTo({
      center: [currentPosition.lon, currentPosition.lat],
      zoom: 17,
      bearing: isDriving && heading !== null ? heading : 0,
      duration: 300,
    });
  }, [recenterRequest, currentPosition, ready, isDriving, heading]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (isDriving && followUser && heading !== null) map.setBearing(heading);
    userMarkerRef.current?.setRotation(heading ?? 0);
    userMarkerRef.current?.getElement().querySelector(".tracking-heading")
      ?.classList.toggle("has-heading", heading !== null);
  }, [heading, isDriving, followUser, currentPosition, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    destMarkerRef.current?.remove();
    destMarkerRef.current = null;
    if (destination) {
      destMarkerRef.current = new Marker({ color: "#F06464" })
        .setLngLat([destination.lon, destination.lat])
        .setPopup(new Popup({ offset: 25 }).setText(destination.name)).addTo(map);
    }
  }, [destination, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const coordinates = plannedRouteCoords.map(([lat, lon]) => [lon, lat]);
    (map.getSource("planned") as GeoJSONSource).setData(lineData(coordinates));
    if (!followUser && !isDriving && coordinates.length > 1) {
      const bounds = new LngLatBounds();
      coordinates.forEach(([lon, lat]) => bounds.extend([lon, lat]));
      map.fitBounds(bounds, { padding: 60, duration: 400, maxZoom: 17 });
    }
  }, [plannedRouteCoords, followUser, isDriving, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource("recorded") as GeoJSONSource).setData(lineData(
      recordedPoints.map(p => [p.longitude, p.latitude])));
  }, [recordedPoints, ready]);

  const handleZoomIn = () => { mapRef.current?.zoomIn(); };
  const handleZoomOut = () => { mapRef.current?.zoomOut(); };
  const handleRecenter = () => {
    if (currentPosition) mapRef.current?.easeTo({
      center: [currentPosition.lon, currentPosition.lat], zoom: 17, duration: 300,
    });
    onRecenter();
  };

  return (
    <div className="tracking-clean-map relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      {mapError && <div role="status" className="absolute left-6 bottom-64 z-[500] max-w-64 rounded-xl bg-[#15191F]/95 p-3 text-xs text-[#F5F7FA]">
        Map unavailable. GPS recording can continue. Check your connection and WebGL support.
      </div>}

      {/* Minimal Map Controls — aligned with GPS pill in Free Drive, shifted cleanly below searchbar & saved strip in Route */}
      <div
        className={`absolute right-6 z-[500] flex flex-col gap-2 transition-all ${
          shiftControlsDown
            ? "bottom-[calc(env(safe-area-inset-bottom)+23rem)] top-44 bottom-auto"
            : "bottom-[calc(env(safe-area-inset-bottom)+18rem)] top-20 bottom-auto"
        }`}
      >
        <button
          onClick={handleZoomIn}
          className="hidden flex h-11 w-11 items-center justify-center rounded-xl border border-[#282E38] bg-[#15191F]/95 text-[#F5F7FA] active:bg-[#1C222B] hover:bg-[#1C222B]"
          aria-label="Zoom In"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          onClick={handleZoomOut}
          className="hidden flex h-11 w-11 items-center justify-center rounded-xl border border-[#282E38] bg-[#15191F]/95 text-[#F5F7FA] active:bg-[#1C222B] hover:bg-[#1C222B]"
          aria-label="Zoom Out"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          onClick={handleRecenter}
          className={`hidden flex h-11 w-11 items-center justify-center rounded-xl border transition-colors ${
            followUser
              ? "border-[#B6FF29]/50 bg-[#15191F] text-[#B6FF29]"
              : "border-[#282E38] bg-[#15191F]/95 text-[#F5F7FA] hover:bg-[#1C222B]"
          }`}
          aria-label="Pusatkan Lokasi"
        >
          <Crosshair className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
