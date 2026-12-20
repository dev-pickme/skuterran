"use client";

import React, { useEffect, useRef } from "react";
import L from "@/lib/leaflet-global";
import "leaflet-rotate";
import { Plus, Minus, Crosshair } from "lucide-react";
import {
  IS_STANDARD_OSM_TILES,
  MAP_TILE_ATTRIBUTION,
  MAP_TILE_URL,
} from "@/lib/map-providers";

interface LiveTrackingMapProps {
  currentPosition: { lat: number; lon: number; accuracyM: number } | null;
  destination: { lat: number; lon: number; name: string } | null;
  plannedRouteCoords: [number, number][];
  recordedPoints: Array<{ latitude: number; longitude: number }>;
  followUser: boolean;
  heading: number | null;
  isDriving: boolean;
  shiftControlsDown?: boolean;
  onUserPan?: () => void;
  onRecenter: () => void;
}

export default function LiveTrackingMap({
  currentPosition,
  destination,
  plannedRouteCoords,
  recordedPoints,
  followUser,
  heading,
  isDriving,
  shiftControlsDown = false,
  onUserPan,
  onRecenter,
}: LiveTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const destMarkerRef = useRef<L.CircleMarker | null>(null);
  const plannedLineRef = useRef<L.Polyline | null>(null);
  const recordedLineRef = useRef<L.Polyline | null>(null);

  // Initialize Leaflet map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: currentPosition
        ? [currentPosition.lat, currentPosition.lon]
        : [-6.2088, 106.8456],
      zoom: 16,
      zoomControl: false,
      rotate: true,
      rotateControl: false,
    });

    L.tileLayer(MAP_TILE_URL, {
      attribution: MAP_TILE_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    map.on("dragstart", () => {
      onUserPan?.();
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      userMarkerRef.current = null;
      accuracyCircleRef.current = null;
      destMarkerRef.current = null;
      plannedLineRef.current = null;
      recordedLineRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Update user GPS marker & accuracy ring
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !currentPosition) return;

    const latLng: [number, number] = [currentPosition.lat, currentPosition.lon];

    if (!userMarkerRef.current) {
      accuracyCircleRef.current = L.circle(latLng, {
        radius: currentPosition.accuracyM,
        color: "#B8F36B",
        weight: 1,
        fillColor: "#B8F36B",
        fillOpacity: 0.1,
      }).addTo(map);

      userMarkerRef.current = L.marker(latLng, {
        icon: L.divIcon({
          className: "tracking-user-marker",
          iconSize: [48, 64],
          iconAnchor: [24, 32],
          html: '<div class="tracking-heading"><span class="tracking-view-cone"></span><img src="/user-marker.png" alt="Your location" width="48" height="64" /></div>',
        }),
        interactive: false,
        zIndexOffset: 1000,
      }).addTo(map);

      map.setView(latLng, 16);
    } else {
      userMarkerRef.current.setLatLng(latLng);
      accuracyCircleRef.current?.setLatLng(latLng);
      accuracyCircleRef.current?.setRadius(currentPosition.accuracyM);
      if (followUser) {
        map.panTo(latLng, { animate: true });
      }
    }
  }, [currentPosition, followUser]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // Leaflet bearing is the rotation of the map, opposite the compass heading.
    const bearing = isDriving && followUser && heading !== null ? -heading : 0;
    map.setBearing(bearing);
    const element = userMarkerRef.current?.getElement()?.querySelector<HTMLElement>(".tracking-heading");
    if (element) {
      element.style.transform = `rotate(${(heading ?? 0) + bearing}deg)`;
      element.classList.toggle("has-heading", heading !== null);
    }
  }, [heading, isDriving, followUser, currentPosition]);

  // Update destination marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (destMarkerRef.current) {
      destMarkerRef.current.remove();
      destMarkerRef.current = null;
    }

    if (destination) {
      destMarkerRef.current = L.circleMarker([destination.lat, destination.lon], {
        radius: 9,
        color: "#0B0D10",
        weight: 3,
        fillColor: "#F06464",
        fillOpacity: 1,
      })
        .bindPopup(destination.name)
        .addTo(map);
    }
  }, [destination]);

  // Update planned OSRM route polyline
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (plannedLineRef.current) {
      plannedLineRef.current.remove();
      plannedLineRef.current = null;
    }

    if (plannedRouteCoords.length > 1) {
      plannedLineRef.current = L.polyline(plannedRouteCoords, {
        color: "#60A5FA",
        weight: 5,
        opacity: 0.85,
        dashArray: "8 6",
      }).addTo(map);

      if (!followUser) {
        map.fitBounds(plannedLineRef.current.getBounds(), {
          padding: [48, 48],
        });
      }
    }
  }, [plannedRouteCoords, followUser]);

  // Update recorded GPS trail polyline
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const coords: [number, number][] = recordedPoints.map((p) => [
      p.latitude,
      p.longitude,
    ]);

    if (!recordedLineRef.current) {
      if (coords.length > 1) {
        recordedLineRef.current = L.polyline(coords, {
          color: "#B8F36B",
          weight: 5,
          opacity: 0.95,
        }).addTo(map);
      }
    } else {
      recordedLineRef.current.setLatLngs(coords);
    }
  }, [recordedPoints]);

  const handleZoomIn = () => {
    mapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut();
  };

  const handleRecenter = () => {
    if (currentPosition && mapRef.current) {
      mapRef.current.setView(
        [currentPosition.lat, currentPosition.lon],
        17,
        { animate: true }
      );
    }
    onRecenter();
  };

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className={`h-full w-full ${IS_STANDARD_OSM_TILES ? "osm-dark-map" : ""}`}
      />

      {/* Minimal Map Controls — aligned with GPS pill in Free Drive, shifted cleanly below searchbar & saved strip in Route */}
      <div
        className={`absolute right-3 z-[500] flex flex-col gap-2 transition-all ${
          shiftControlsDown
            ? "top-[calc(env(safe-area-inset-top)+12rem)] md:top-44"
            : "top-[calc(env(safe-area-inset-top)+2rem)] md:top-20"
        }`}
      >
        <button
          onClick={handleZoomIn}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#282E38] bg-[#15191F]/95 text-[#F5F7FA] active:bg-[#1C222B] hover:bg-[#1C222B]"
          aria-label="Zoom In"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          onClick={handleZoomOut}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#282E38] bg-[#15191F]/95 text-[#F5F7FA] active:bg-[#1C222B] hover:bg-[#1C222B]"
          aria-label="Zoom Out"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          onClick={handleRecenter}
          className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors ${
            followUser
              ? "border-[#B8F36B]/50 bg-[#15191F] text-[#B8F36B]"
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
