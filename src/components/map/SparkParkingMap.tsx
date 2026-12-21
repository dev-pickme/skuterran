"use client";

import React, { useEffect, useRef, useState } from "react";
import { Map, Marker, AttributionControl, getVersion, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { NAVIGATION_MAP_STYLE, applyNavigationMapStyle } from "@/lib/map-style";

setWorkerUrl(`/maplibre/${getVersion()}/maplibre-gl-worker.mjs`);

export interface ScooterParkingSpot {
  id: string;
  user_id: string;
  username: string;
  address: string;
  latitude: number;
  longitude: number;
  photos: string[];
  charger_available: boolean;
  free_parking: boolean;
  location_type: "indoor" | "outdoor";
  created_at: string;
}

interface SparkParkingMapProps {
  spots: ScooterParkingSpot[];
  selectedSpotId: string | null;
  userPosition: { lat: number; lon: number } | null;
  focusCoords: { lat: number; lon: number } | null;
  pickMode?: boolean;
  pickedLocation?: { lat: number; lon: number } | null;
  onSelectSpot: (spot: ScooterParkingSpot) => void;
  onPickLocation?: (lat: number, lon: number) => void;
}

const SCOOTER_ICON_HTML = `
  <svg xmlns="http://www.w3.org/2000/svg" width="38" height="51" viewBox="0 0 38 51" fill="none">
    <path d="M19 49.5 4.1 29.9C-5 17.8 3.7 1.5 19 1.5s28.1 16.3 19 28.4L19 49.5Z" fill="#14181E" stroke="#B6FF29" stroke-width="2"/>
    <g stroke="#B6FF29" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12.5" cy="24.7" r="2.6"/><circle cx="25.5" cy="24.7" r="2.6"/>
      <path d="M15.1 24.7h7.1l2-9h-3.3m-2.6 0h3.8M12.5 22v-3l2-2"/>
    </g>
  </svg>
`;

const SELECTED_SCOOTER_ICON_HTML = `
  <svg xmlns="http://www.w3.org/2000/svg" width="38" height="51" viewBox="0 0 38 51" fill="none">
    <path d="M19 49.5 4.1 29.9C-5 17.8 3.7 1.5 19 1.5s28.1 16.3 19 28.4L19 49.5Z" fill="#B6FF29" stroke="#14181E" stroke-width="2"/>
    <g stroke="#14181E" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12.5" cy="24.7" r="2.6"/><circle cx="25.5" cy="24.7" r="2.6"/>
      <path d="M15.1 24.7h7.1l2-9h-3.3m-2.6 0h3.8M12.5 22v-3l2-2"/>
    </g>
  </svg>
`;

export default function SparkParkingMap({
  spots, selectedSpotId, userPosition, focusCoords, pickMode = false,
  pickedLocation = null, onSelectSpot, onPickLocation,
}: SparkParkingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<Map | null>(null);
  const spotMarkersRef = useRef<Marker[]>([]);
  const userMarkerRef = useRef<Marker | null>(null);
  const pickMarkerRef = useRef<Marker | null>(null);
  const initialPosition = useRef(userPosition);
  const pickModeRef = useRef(pickMode);
  const onPickRef = useRef(onPickLocation);
  const [mapError, setMapError] = useState(false);
  pickModeRef.current = pickMode;
  onPickRef.current = onPickLocation;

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
    map.addControl(new AttributionControl({ compact: true }), "top-left");
    map.on("load", () => {
      applyNavigationMapStyle(map);
      setMapError(false);
    });
    map.on("error", () => { if (!map.isStyleLoaded()) setMapError(true); });
    map.on("click", (event) => {
      if (pickModeRef.current) onPickRef.current?.(event.lngLat.lat, event.lngLat.lng);
    });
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
    if (!userMarkerRef.current) {
      const element = document.createElement("div");
      element.className = "tracking-user-marker";
      element.style.width = "48px";
      element.style.height = "64px";
      element.innerHTML = '<div class="tracking-heading"><img src="/user-marker.png" alt="Your location" width="48" height="64" /></div>';
      userMarkerRef.current = new Marker({ element, rotationAlignment: "map" })
        .setLngLat([userPosition.lon, userPosition.lat]).addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userPosition.lon, userPosition.lat]);
    }
  }, [userPosition]);

  useEffect(() => {
    if (!focusCoords) return;
    mapRef.current?.easeTo({ center: [focusCoords.lon, focusCoords.lat], zoom: 16, duration: 300 });
  }, [focusCoords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    pickMarkerRef.current?.remove();
    pickMarkerRef.current = null;
    if (pickedLocation) {
      const element = document.createElement("div");
      element.className = "h-5 w-5 rounded-full border-[3px] border-[#0B0D10] bg-[#B6FF29]";
      pickMarkerRef.current = new Marker({ element })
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
      element.innerHTML = spot.id === selectedSpotId ? SELECTED_SCOOTER_ICON_HTML : SCOOTER_ICON_HTML;
      element.addEventListener("click", event => {
        event.stopPropagation();
        onSelectSpot(spot);
      });
      return new Marker({ element, anchor: "bottom", offset: [0, 2] })
        .setLngLat([spot.longitude, spot.latitude]).addTo(map);
    });
    return () => {
      spotMarkersRef.current.forEach(marker => marker.remove());
      spotMarkersRef.current = [];
    };
  }, [spots, selectedSpotId, onSelectSpot]);

  return (
    <div className="tracking-clean-map relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      {mapError && (
        <div role="status" className="absolute inset-x-5 top-24 z-[500] rounded-xl bg-[#15191F]/95 p-3 text-sm text-[#F5F7FA]">
          Map unavailable. Check your connection and WebGL support.
        </div>
      )}
    </div>
  );
}
