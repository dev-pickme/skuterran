import type { ElectricScooter } from "@/data/scooters";

export function mapScooterRow(row: Record<string, unknown>): ElectricScooter {
  return {
    id: String(row.id),
    brand: String(row.brand),
    model: String(row.model),
    maxSpeedKmh: Number(row.max_speed_kmh),
    rangeKm: Number(row.range_km),
    motorPower: String(row.motor_power || "-"),
    battery: String(row.battery || "-"),
    weightKg: Number(row.weight_kg),
    tire: String(row.tire || "-"),
    category: row.category as ElectricScooter["category"],
    imageUrl: typeof row.image_url === "string" ? row.image_url : null,
  };
}

export function scooterIdFromNames(brand: string, model: string) {
  return `${brand}-${model}`
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function scooterPhotoPathFromUrl(url: string | null | undefined) {
  if (!url) return null;
  const marker = "/storage/v1/object/public/scooter-photos/";
  const pathStart = url.indexOf(marker);
  if (pathStart < 0) return null;
  return decodeURIComponent(url.slice(pathStart + marker.length).split("?")[0]);
}
