"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import { Plus, Minus, Crosshair } from "lucide-react";
import {
  IS_STANDARD_OSM_TILES,
  MAP_TILE_ATTRIBUTION,
  MAP_TILE_URL,
} from "@/lib/map-providers";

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
  <div style="width:36px;height:36px;border-radius:12px;background:#15191F;border:2px solid #B6FF29;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 16px rgba(0,0,0,0.45);">
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B6FF29" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="6" cy="17" r="3"/>
      <circle cx="18" cy="17" r="3"/>
      <path d="M9 17h6l2-9h-3"/>
      <path d="M13 8h3"/>
      <path d="M6 14v-3l2-2"/>
    </svg>
  </div>
`;

const SELECTED_SCOOTER_ICON_HTML = `
  <div style="width:42px;height:42px;border-radius:14px;background:#B6FF29;border:2.5px solid #0B0D10;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 22px rgba(182,255,41,0.45);">
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0B0D10" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="6" cy="17" r="3"/>
      <circle cx="18" cy="17" r="3"/>
      <path d="M9 17h6l2-9h-3"/>
      <path d="M13 8h3"/>
      <path d="M6 14v-3l2-2"/>
    </svg>
  </div>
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
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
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

    L.tileLayer(MAP_TILE_URL, {
      attribution: MAP_TILE_ATTRIBUTION,
      maxZoom: 19,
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
      userMarkerRef.current = L.circleMarker(
        [userPosition.lat, userPosition.lon],
        {
          radius: 7,
          color: "#0B0D10",
          weight: 2.5,
          fillColor: "#38BDF8",
          fillOpacity: 1,
        }
      ).addTo(map);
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
        iconSize: isSelected ? [42, 42] : [36, 36],
        iconAnchor: isSelected ? [21, 21] : [18, 18],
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
        className={`h-full w-full ${IS_STANDARD_OSM_TILES ? "osm-dark-map" : ""}`}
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
