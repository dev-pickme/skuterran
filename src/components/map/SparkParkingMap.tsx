"use client";

import React, { useEffect, useRef, useState } from "react";
import { Map, Marker, getVersion, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { NAVIGATION_MAP_STYLE, applyNavigationMapStyle } from "@/lib/map-style";

setWorkerUrl(`/maplibre/${getVersion()}/maplibre-gl-worker.mjs`);

export interface ScooterParkingSpot {
  id: string;
  user_id: string;
  username: string;
  name: string | null;
  address: string;
  latitude: number;
  longitude: number;
  photos: string[];
  charger_available: boolean;
  free_parking: boolean;
  has_canopy: boolean;
  location_type: "indoor" | "outdoor";
  created_at: string;
}

interface SparkParkingMapProps {
  spots: ScooterParkingSpot[];
  selectedSpotId: string | null;
  userPosition: { lat: number; lon: number } | null;
  focusCoords: { lat: number; lon: number } | null;
  pickMode?: boolean;
  explorerStyle?: boolean;
  pickedLocation?: { lat: number; lon: number } | null;
  onSelectSpot: (spot: ScooterParkingSpot) => void;
  onPickLocation?: (lat: number, lon: number) => void;
  onUserPan?: () => void;
}

export default function SparkParkingMap({
  spots, selectedSpotId, userPosition, focusCoords, pickMode = false, explorerStyle = false,
  pickedLocation = null, onSelectSpot, onPickLocation,
  onUserPan,
}: SparkParkingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<Map | null>(null);
  const spotMarkersRef = useRef<Marker[]>([]);
  const userMarkerRef = useRef<Marker | null>(null);
  const markerStyleRef = useRef<boolean | null>(null);
  const pickMarkerRef = useRef<Marker | null>(null);
  const initialPosition = useRef(userPosition);
  const pickModeRef = useRef(pickMode);
  const onPickRef = useRef(onPickLocation);
  const onUserPanRef = useRef(onUserPan);
  const [mapError, setMapError] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  pickModeRef.current = pickMode;
  onPickRef.current = onPickLocation;
  onUserPanRef.current = onUserPan;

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
    mapRef.current = map;
    map.on("load", () => {
      applyNavigationMapStyle(map);
      setMapError(false);
      setMapReady(true);
    });
    map.on("error", () => { if (!map.isStyleLoaded()) setMapError(true); });
    map.on("click", (event) => {
      if (pickModeRef.current) onPickRef.current?.(event.lngLat.lat, event.lngLat.lng);
    });
    map.on("dragstart", () => { if (!pickModeRef.current) onUserPanRef.current?.(); });
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      spotMarkersRef.current.forEach(marker => marker.remove());
      userMarkerRef.current?.remove();
      pickMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
      spotMarkersRef.current = [];
      userMarkerRef.current = null;
      pickMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userPosition) return;
    if (markerStyleRef.current !== explorerStyle) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      markerStyleRef.current = explorerStyle;
    }
    if (!userMarkerRef.current) {
      const element = document.createElement("div");
      element.className = "tracking-user-marker";
      element.style.width = "48px";
      element.style.height = "48px";
      element.style.pointerEvents = "none";
      element.setAttribute("aria-hidden", "true");
      element.innerHTML = explorerStyle
        ? '<div class="tracking-heading"><img class="tracking-view-cone" src="/figma/spark/view-cone.svg" alt="" width="48" height="64" /><img class="tracking-user-img" src="/figma/spark/user-marker.png" alt="" width="48" height="48" /></div>'
        : '<div class="tracking-heading"><img class="tracking-user-img" src="/figma/spark/user-marker.png" alt="Your location" width="48" height="48" /></div>';
      userMarkerRef.current = new Marker({ element, rotationAlignment: "map" })
        .setLngLat([userPosition.lon, userPosition.lat]).addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userPosition.lon, userPosition.lat]);
    }
  }, [userPosition, explorerStyle]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !focusCoords) return;
    const height = map.getCanvas().clientHeight;
    map.easeTo({
      center: [focusCoords.lon, focusCoords.lat],
      zoom: 16,
      padding: explorerStyle
        ? { top: 24, right: 0, bottom: Math.min(480, Math.round(height * 0.52)), left: 0 }
        : { top: 0, right: 0, bottom: 0, left: 0 },
      duration: 300,
    });
  }, [focusCoords, explorerStyle, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    pickMarkerRef.current?.remove();
    pickMarkerRef.current = null;
    if (pickedLocation) {
      const element = document.createElement("div");
      element.setAttribute("aria-hidden", "true");
      element.style.width = "38px";
      element.style.height = "51px";
      element.style.pointerEvents = "none";
      const image = document.createElement("img");
      image.src = "/figma/spark/park-pin-selected.svg";
      image.alt = "";
      image.width = 38;
      image.height = 51;
      image.draggable = false;
      image.style.display = "block";
      element.replaceChildren(image);
      pickMarkerRef.current = new Marker({ element, anchor: "bottom", offset: [0, 2] })
        .setLngLat([pickedLocation.lon, pickedLocation.lat]).addTo(map);
    }
  }, [pickedLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    spotMarkersRef.current.forEach(marker => marker.remove());
    spotMarkersRef.current = spots.map(spot => {
      const element = document.createElement("button");
      element.type = "button";
      element.setAttribute("aria-label", spot.address);
      element.setAttribute("aria-pressed", String(spot.id === selectedSpotId));
      element.className = "h-[51px] w-[38px] cursor-pointer border-0 bg-transparent p-0";
      element.style.width = "38px";
      element.style.height = "51px";
      element.style.padding = "0";
      element.style.border = "0";
      element.style.background = "transparent";
      element.style.pointerEvents = "auto";
      const markerImage = explorerStyle
        ? (spot.id === selectedSpotId ? "/figma/spark/park-pin-selected.svg" : "/figma/spark/park-pin.svg")
        : (spot.id === selectedSpotId ? "/parking-marker-selected.png" : "/parking-marker-unselected.png");
      const image = document.createElement("img");
      image.src = markerImage;
      image.alt = "";
      image.width = 38;
      image.height = 51;
      image.draggable = false;
      image.style.display = "block";
      image.style.width = "38px";
      image.style.height = "51px";
      element.replaceChildren(image);
      element.addEventListener("click", event => {
        event.stopPropagation();
        onSelectSpot(spot);
      });
      const marker = new Marker({ element, anchor: "bottom", offset: [0, 2] })
        .setLngLat([spot.longitude, spot.latitude]).addTo(map);
      if (spot.id === selectedSpotId) marker.getElement().style.zIndex = "1000";
      return marker;
    });
    return () => {
      spotMarkersRef.current.forEach(marker => marker.remove());
      spotMarkersRef.current = [];
    };
  }, [spots, selectedSpotId, onSelectSpot, explorerStyle]);

  return (
    <div className="tracking-clean-map relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      {mapError && (
        <div role="status" className="page-inset-x absolute top-24 z-[500] rounded-xl bg-[#FAFAFA]/95 p-3 text-sm text-[#1C1C1E]">
          Map unavailable. Check your connection and WebGL support.
        </div>
      )}
    </div>
  );
}
