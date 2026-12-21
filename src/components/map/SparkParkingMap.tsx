"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import { Plus, Minus, Crosshair } from "lucide-react";
import { MAP_TILE_ATTRIBUTION } from "@/lib/map-providers";

// Carto Positron is the raster counterpart of the OpenFreeMap Positron style
// used by LiveTrackingMap, keeping the parking map visually consistent.
const TRACKING_TILE_URL = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";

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
  onRecenter: () => void;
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
  spots,
  selectedSpotId,
  userPosition,
  focusCoords,
  pickMode = false,
  pickedLocation = null,
  onSelectSpot,
  onPickLocation,
  onRecenter,
}: SparkParkingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const spotMarkersRef = useRef<L.Marker[]>([]);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const pickMarkerRef = useRef<L.CircleMarker | null>(null);
  const pickModeRef = useRef(pickMode);
  const onPickRef = useRef(onPickLocation);

  pickModeRef.current = pickMode;
  onPickRef.current = onPickLocation;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: userPosition
        ? [userPosition.lat, userPosition.lon]
        : [-6.2088, 106.8456],
      zoom: 15,
      zoomControl: false,
    });

    L.tileLayer(TRACKING_TILE_URL, {
      attribution: `${MAP_TILE_ATTRIBUTION} | © CARTO`,
      maxZoom: 19,
      subdomains: "abcd",
    }).addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      if (pickModeRef.current && onPickRef.current) {
        onPickRef.current(e.latlng.lat, e.latlng.lng);
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      spotMarkersRef.current = [];
      userMarkerRef.current = null;
      pickMarkerRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // User location dot
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userPosition) return;

    if (!userMarkerRef.current) {
      const icon = L.divIcon({
        className: "tracking-user-marker",
        html: '<div class="tracking-heading"><span class="tracking-view-cone"></span><img src="/user-marker.png" alt="" width="48" height="64" /></div>',
        iconSize: [48, 64],
        iconAnchor: [24, 32],
      });
      userMarkerRef.current = L.marker([userPosition.lat, userPosition.lon], { icon }).addTo(map);
    } else {
      userMarkerRef.current.setLatLng([userPosition.lat, userPosition.lon]);
    }
  }, [userPosition]);

  // Focus coords
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusCoords) return;
    map.setView([focusCoords.lat, focusCoords.lon], 16, { animate: true });
  }, [focusCoords]);

  // Picked location marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (pickMarkerRef.current) {
      pickMarkerRef.current.remove();
      pickMarkerRef.current = null;
    }

    if (pickedLocation) {
      pickMarkerRef.current = L.circleMarker(
        [pickedLocation.lat, pickedLocation.lon],
        {
          radius: 10,
          color: "#0B0D10",
          weight: 3,
          fillColor: "#B6FF29",
          fillOpacity: 1,
        }
      ).addTo(map);
    }
  }, [pickedLocation]);

  // Render parking spot markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    spotMarkersRef.current.forEach((m) => m.remove());
    spotMarkersRef.current = [];

    spots.forEach((spot) => {
      const isSelected = spot.id === selectedSpotId;
      const icon = L.divIcon({
        className: "",
        html: isSelected ? SELECTED_SCOOTER_ICON_HTML : SCOOTER_ICON_HTML,
        iconSize: [38, 51],
        iconAnchor: [19, 49],
      });

      const marker = L.marker([spot.latitude, spot.longitude], { icon }).addTo(
        map
      );
      marker.on("click", () => {
        onSelectSpot(spot);
      });
      spotMarkersRef.current.push(marker);
    });
  }, [spots, selectedSpotId, onSelectSpot]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
      />

      {/* Zoom & Recenter Controls */}
      <div className="absolute right-6 bottom-[calc(env(safe-area-inset-bottom)+17rem)] md:top-[calc(env(safe-area-inset-top)+5.5rem)] md:bottom-auto z-[500] flex flex-col gap-2">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          className="hidden md:flex h-11 w-11 items-center justify-center rounded-xl border border-[#282E38] bg-[#15191F]/95 text-[#F5F7FA] hover:bg-[#1C222B]"
          aria-label="Zoom In"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          className="hidden md:flex h-11 w-11 items-center justify-center rounded-xl border border-[#282E38] bg-[#15191F]/95 text-[#F5F7FA] hover:bg-[#1C222B]"
          aria-label="Zoom Out"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onRecenter}
          className="hidden md:flex h-11 w-11 items-center justify-center rounded-xl border border-[#282E38] bg-[#15191F]/95 text-[#B6FF29] hover:bg-[#1C222B]"
          aria-label="Recenter"
        >
          <Crosshair className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
