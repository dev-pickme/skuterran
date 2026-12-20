import L from "leaflet";

// leaflet-rotate extends the Leaflet instance exposed on the browser global.
(globalThis as typeof globalThis & { L: typeof L }).L = L;
export default L;
