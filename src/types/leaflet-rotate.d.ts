import "leaflet";

declare module "leaflet" {
  interface MapOptions {
    rotate?: boolean;
    rotateControl?: boolean;
  }
  interface Map {
    setBearing(degrees: number): void;
  }
}

declare module "leaflet-rotate";
