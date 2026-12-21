"use client";

import React, { useEffect, useRef } from "react";
import { Map, Marker, LngLatBounds, AttributionControl, getVersion, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

setWorkerUrl(`/maplibre/${getVersion()}/maplibre-gl-worker.mjs`);

interface TripRouteMapProps {
  points: Array<{ latitude: number; longitude: number }>;
  startLat?: number | null;
  startLon?: number | null;
  endLat?: number | null;
  endLon?: number | null;
  heightClass?: string;
}

export default function TripRouteMap({ points, startLat, startLon, endLat, endLon, heightClass = "h-72 h-96" }: TripRouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!containerRef.current) return;
    const coords: [number, number][] = points.map(p => [p.longitude, p.latitude]);
    const first: [number, number] = coords[0] ?? (startLat != null && startLon != null ? [startLon, startLat] : [106.8456, -6.2088]);
    const last: [number, number] = coords[coords.length - 1] ?? (endLat != null && endLon != null ? [endLon, endLat] : first);
    const map = new Map({ container: containerRef.current, style: "https://tiles.openfreemap.org/styles/positron", center: first, zoom: 15, attributionControl: false });
    map.addControl(new AttributionControl({ compact: true }), "top-left");
    map.on("load", () => {
      if (coords.length > 1) {
        map.addSource("trip", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } } });
        map.addLayer({ id: "trip-border", type: "line", source: "trip", paint: { "line-color": "#0B0D10", "line-width": 7 } });
        map.addLayer({ id: "trip-line", type: "line", source: "trip", paint: { "line-color": "#B6FF29", "line-width": 4 } });
        const bounds = new LngLatBounds(); coords.forEach(c => bounds.extend(c));
        map.fitBounds(bounds, { padding: 40, maxZoom: 17 });
      }
    });
    const startPin = document.createElement("img");
    startPin.src = "/figma/latest/16168b25b1ec13ed.svg";
    startPin.alt = "";
    new Marker({ element: startPin, anchor: "bottom" }).setLngLat(first).addTo(map);
    if (first[0] !== last[0] || first[1] !== last[1]) {
      const endPin = document.createElement("img");
      endPin.src = "/figma/latest/92f2e4fa1c3e8d11.svg";
      endPin.alt = "";
      new Marker({ element: endPin, anchor: "bottom" }).setLngLat(last).addTo(map);
    }
    const observer = new ResizeObserver(() => map.resize()); observer.observe(containerRef.current);
    return () => { observer.disconnect(); map.remove(); };
  }, [points, startLat, startLon, endLat, endLon]);
  return <div ref={containerRef} className={`w-full overflow-hidden rounded-xl border border-[#282E38] ${heightClass}`} />;
}
