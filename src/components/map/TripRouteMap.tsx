"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import {
  IS_STANDARD_OSM_TILES,
  MAP_TILE_ATTRIBUTION,
  MAP_TILE_URL,
} from "@/lib/map-providers";

interface TripRouteMapProps {
  points: Array<{ latitude: number; longitude: number }>;
  startLat?: number | null;
  startLon?: number | null;
  endLat?: number | null;
  endLon?: number | null;
  heightClass?: string;
}

export default function TripRouteMap({
  points,
  startLat,
  startLon,
  endLat,
  endLon,
  heightClass = "h-72 sm:h-96",
}: TripRouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const fallbackCenter: [number, number] =
      points.length > 0
        ? [points[0].latitude, points[0].longitude]
        : startLat && startLon
          ? [startLat, startLon]
          : [-6.2088, 106.8456];

    const map = L.map(containerRef.current, {
      center: fallbackCenter,
      zoom: 15,
      zoomControl: true,
    });

    L.tileLayer(MAP_TILE_URL, {
      attribution: MAP_TILE_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    const coords: [number, number][] = points.map((p) => [
      p.latitude,
      p.longitude,
    ]);

    if (coords.length > 1) {
      const polyline = L.polyline(coords, {
        color: "#B8F36B",
        weight: 4,
        opacity: 0.9,
      }).addTo(map);
      map.fitBounds(polyline.getBounds(), { padding: [32, 32] });
    }

    const sLat = coords[0]?.[0] ?? startLat;
    const sLon = coords[0]?.[1] ?? startLon;
    if (sLat != null && sLon != null) {
      L.circleMarker([sLat, sLon], {
        radius: 7,
        color: "#0B0D10",
        weight: 2,
        fillColor: "#B8F36B",
        fillOpacity: 1,
      })
        .bindPopup("Titik Awal")
        .addTo(map);
    }

    const eLat = coords[coords.length - 1]?.[0] ?? endLat;
    const eLon = coords[coords.length - 1]?.[1] ?? endLon;
    if (eLat != null && eLon != null) {
      L.circleMarker([eLat, eLon], {
        radius: 7,
        color: "#0B0D10",
        weight: 2,
        fillColor: "#F06464",
        fillOpacity: 1,
      })
        .bindPopup("Titik Akhir")
        .addTo(map);
    }

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [points, startLat, startLon, endLat, endLon]);

  return (
    <div
      ref={containerRef}
      className={`w-full rounded-2xl border border-[#282E38] overflow-hidden ${heightClass} ${
        IS_STANDARD_OSM_TILES ? "osm-dark-map" : ""
      }`}
    />
  );
}
