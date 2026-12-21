import type { Map } from "maplibre-gl";

export const NAVIGATION_MAP_STYLE = "https://tiles.openfreemap.org/styles/positron";

/** Shared street-label treatment for the tracking and parking maps. */
export function applyNavigationMapStyle(map: Map) {
  for (const layer of map.getStyle().layers) {
    if (layer.type !== "symbol") continue;
    if (layer["source-layer"] !== "transportation_name" || layer.layout?.["icon-image"]) {
      map.setLayoutProperty(layer.id, "visibility", "none");
    } else {
      map.setLayerZoomRange(layer.id, Math.max(layer.minzoom ?? 0, 15), layer.maxzoom ?? 24);
    }
  }
}
