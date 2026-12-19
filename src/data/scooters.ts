export interface ElectricScooter {
  id: string;
  brand: string;
  model: string;
  maxSpeedKmh: number;
  rangeKm: number;
  motorPower: string;
  battery: string;
  weightKg: number;
  tire: string;
  category: "Commuter" | "Performance" | "Off-Road" | "Compact";
  isCustom?: boolean;
}

export const ELECTRIC_SCOOTERS: ElectricScooter[] = [
  // Xiaomi
  {
    id: "xiaomi-4-ultra",
    brand: "Xiaomi",
    model: "Electric Scooter 4 Ultra",
    maxSpeedKmh: 25,
    rangeKm: 70,
    motorPower: "500W (Peak 940W)",
    battery: "561.5 Wh (12.000 mAh)",
    weightKg: 24.5,
    tire: '10" DuraGel Self-Sealing',
    category: "Commuter",
  },
  {
    id: "xiaomi-4-pro-2nd",
    brand: "Xiaomi",
    model: "Electric Scooter 4 Pro (2nd Gen)",
    maxSpeedKmh: 25,
    rangeKm: 60,
    motorPower: "400W (Peak 1000W)",
    battery: "468 Wh (10.000 mAh)",
    weightKg: 19,
    tire: '10" Tubeless',
    category: "Commuter",
  },
  {
    id: "xiaomi-4-lite-2nd",
    brand: "Xiaomi",
    model: "Electric Scooter 4 Lite (2nd Gen)",
    maxSpeedKmh: 25,
    rangeKm: 25,
    motorPower: "300W (Peak 390W)",
    battery: "221 Wh (9.600 mAh)",
    weightKg: 16.2,
    tire: '10" Pneumatic',
    category: "Compact",
  },
  {
    id: "xiaomi-pro-2",
    brand: "Xiaomi",
    model: "Mi Electric Scooter Pro 2",
    maxSpeedKmh: 25,
    rangeKm: 45,
    motorPower: "300W (Peak 600W)",
    battery: "474 Wh (12.800 mAh)",
    weightKg: 14.2,
    tire: '8.5" Pneumatic',
    category: "Commuter",
  },
  {
    id: "xiaomi-essential",
    brand: "Xiaomi",
    model: "Mi Electric Scooter 3",
    maxSpeedKmh: 25,
    rangeKm: 30,
    motorPower: "300W (Peak 600W)",
    battery: "275 Wh (7.650 mAh)",
    weightKg: 13.2,
    tire: '8.5" Pneumatic',
    category: "Compact",
  },

  // Segway-Ninebot
  {
    id: "ninebot-max-g2",
    brand: "Segway-Ninebot",
    model: "Ninebot KickScooter MAX G2",
    maxSpeedKmh: 35,
    rangeKm: 70,
    motorPower: "450W (Peak 1000W)",
    battery: "551 Wh (15.300 mAh)",
    weightKg: 24.3,
    tire: '10" RideyLONG Self-Healing',
    category: "Commuter",
  },
  {
    id: "ninebot-max-g30p",
    brand: "Segway-Ninebot",
    model: "Ninebot KickScooter MAX G30P",
    maxSpeedKmh: 30,
    rangeKm: 65,
    motorPower: "350W (Peak 700W)",
    battery: "551 Wh (15.300 mAh)",
    weightKg: 19.1,
    tire: '10" Tubeless Pneumatic',
    category: "Commuter",
  },
  {
    id: "ninebot-f2-pro",
    brand: "Segway-Ninebot",
    model: "Ninebot KickScooter F2 Pro",
    maxSpeedKmh: 32,
    rangeKm: 55,
    motorPower: "450W (Peak 900W)",
    battery: "460 Wh (12.800 mAh)",
    weightKg: 18.5,
    tire: '10" Self-Sealing Tubeless',
    category: "Commuter",
  },
  {
    id: "ninebot-e2-plus",
    brand: "Segway-Ninebot",
    model: "Ninebot KickScooter E2 Plus",
    maxSpeedKmh: 25,
    rangeKm: 25,
    motorPower: "300W (Peak 500W)",
    battery: "220 Wh (10.200 mAh)",
    weightKg: 14.4,
    tire: '8.1" Inner Hollow',
    category: "Compact",
  },
  {
    id: "ninebot-gt1",
    brand: "Segway-Ninebot",
    model: "Segway SuperScooter GT1",
    maxSpeedKmh: 60,
    rangeKm: 70,
    motorPower: "1400W (Peak 3000W)",
    battery: "1008 Wh (20.000 mAh)",
    weightKg: 47.6,
    tire: '11" Self-Sealing Tubeless',
    category: "Performance",
  },
  {
    id: "ninebot-gt2",
    brand: "Segway-Ninebot",
    model: "Segway SuperScooter GT2",
    maxSpeedKmh: 70,
    rangeKm: 90,
    motorPower: "2x 1500W (Peak 6000W)",
    battery: "1512 Wh (30.000 mAh)",
    weightKg: 52.6,
    tire: '11" Self-Sealing Tubeless',
    category: "Performance",
  },

  // Dualtron (Minimotors)
  {
    id: "dualtron-thunder-3",
    brand: "Dualtron",
    model: "Dualtron Thunder 3",
    maxSpeedKmh: 100,
    rangeKm: 125,
    motorPower: "2x 2500W (Peak 10800W)",
    battery: "72V 40Ah (2880 Wh)",
    weightKg: 50,
    tire: '11" Tubeless Ultra-Wide',
    category: "Off-Road",
  },
  {
    id: "dualtron-victor-luxury-plus",
    brand: "Dualtron",
    model: "Dualtron Victor Luxury+",
    maxSpeedKmh: 80,
    rangeKm: 100,
    motorPower: "2x 1300W (Peak 4300W)",
    battery: "60V 35Ah (2100 Wh)",
    weightKg: 37.8,
    tire: '10" Tubeless Pneumatic',
    category: "Performance",
  },
  {
    id: "dualtron-mini-special",
    brand: "Dualtron",
    model: "Dualtron Mini Special Long Body",
    maxSpeedKmh: 52,
    rangeKm: 65,
    motorPower: "2x 450W (Peak 1450W)",
    battery: "52V 21Ah (1092 Wh)",
    weightKg: 23,
    tire: '9" Pneumatic',
    category: "Commuter",
  },
  {
    id: "dualtron-pop",
    brand: "Dualtron",
    model: "Dualtron Pop",
    maxSpeedKmh: 52,
    rangeKm: 50,
    motorPower: "2x 450W (Peak 1450W)",
    battery: "52V 14Ah (728 Wh)",
    weightKg: 22.8,
    tire: '9" Tubeless',
    category: "Commuter",
  },
  {
    id: "dualtron-spider-max",
    brand: "Dualtron",
    model: "Dualtron Spider Max",
    maxSpeedKmh: 80,
    rangeKm: 100,
    motorPower: "2x 1200W (Peak 4000W)",
    battery: "60V 30Ah (1800 Wh)",
    weightKg: 29.8,
    tire: '10" Tubeless',
    category: "Performance",
  },

  // VSETT
  {
    id: "vsett-10-plus",
    brand: "VSETT",
    model: "VSETT 10+",
    maxSpeedKmh: 80,
    rangeKm: 130,
    motorPower: "2x 1400W (Peak 4200W)",
    battery: "60V 25.6Ah (1536 Wh)",
    weightKg: 36,
    tire: '10" Pneumatic',
    category: "Performance",
  },
  {
    id: "vsett-9-plus",
    brand: "VSETT",
    model: "VSETT 9+",
    maxSpeedKmh: 50,
    rangeKm: 70,
    motorPower: "2x 650W",
    battery: "48V 19.2Ah (921 Wh)",
    weightKg: 25,
    tire: '8.5" Pneumatic',
    category: "Commuter",
  },
  {
    id: "vsett-8",
    brand: "VSETT",
    model: "VSETT 8",
    maxSpeedKmh: 42,
    rangeKm: 55,
    motorPower: "600W Single",
    battery: "48V 15.6Ah (748 Wh)",
    weightKg: 19,
    tire: '8.5" Pneumatic + Solid Rear',
    category: "Commuter",
  },

  // Kaabo
  {
    id: "kaabo-wolf-king-gtr",
    brand: "Kaabo",
    model: "Wolf King GTR",
    maxSpeedKmh: 105,
    rangeKm: 180,
    motorPower: "2x 2000W (Peak 13440W)",
    battery: "72V 35Ah (2520 Wh)",
    weightKg: 63,
    tire: '12" Hybrid Tubeless',
    category: "Off-Road",
  },
  {
    id: "kaabo-mantis-king-gt",
    brand: "Kaabo",
    model: "Mantis King GT",
    maxSpeedKmh: 70,
    rangeKm: 90,
    motorPower: "2x 1100W (Peak 4200W)",
    battery: "60V 24Ah (1440 Wh)",
    weightKg: 33.1,
    tire: '10" Pneumatic',
    category: "Performance",
  },
  {
    id: "kaabo-skywalker-10h",
    brand: "Kaabo",
    model: "Skywalker 10H",
    maxSpeedKmh: 50,
    rangeKm: 65,
    motorPower: "800W Single",
    battery: "48V 15.6Ah (748 Wh)",
    weightKg: 21.4,
    tire: '10" Pneumatic',
    category: "Commuter",
  },

  // NIU
  {
    id: "niu-kqi3-max",
    brand: "NIU",
    model: "KQi3 Max",
    maxSpeedKmh: 38,
    rangeKm: 65,
    motorPower: "450W (Peak 900W)",
    battery: "608.4 Wh (48V 12.6Ah)",
    weightKg: 21,
    tire: '9.5" Self-Healing Tubeless',
    category: "Commuter",
  },
  {
    id: "niu-kqi3-pro",
    brand: "NIU",
    model: "KQi3 Pro",
    maxSpeedKmh: 32,
    rangeKm: 50,
    motorPower: "350W (Peak 700W)",
    battery: "486 Wh",
    weightKg: 20.3,
    tire: '9.5" Pneumatic Tubeless',
    category: "Commuter",
  },
  {
    id: "niu-kqi2-pro",
    brand: "NIU",
    model: "KQi2 Pro",
    maxSpeedKmh: 28,
    rangeKm: 40,
    motorPower: "300W (Peak 600W)",
    battery: "365 Wh",
    weightKg: 18.4,
    tire: '10" Tubeless',
    category: "Compact",
  },
  {
    id: "niu-kqi-air",
    brand: "NIU",
    model: "KQi Air (Carbon)",
    maxSpeedKmh: 32,
    rangeKm: 50,
    motorPower: "350W (Peak 700W)",
    battery: "451.2 Wh",
    weightKg: 11.9,
    tire: '9.5" Tubeless',
    category: "Compact",
  },

  // Inokim
  {
    id: "inokim-oxo",
    brand: "Inokim",
    model: "Inokim OXO",
    maxSpeedKmh: 65,
    rangeKm: 110,
    motorPower: "2x 1000W",
    battery: "60V 25.6Ah (1536 Wh)",
    weightKg: 33.5,
    tire: '10" Pneumatic',
    category: "Off-Road",
  },
  {
    id: "inokim-light-2",
    brand: "Inokim",
    model: "Inokim Light 2",
    maxSpeedKmh: 35,
    rangeKm: 40,
    motorPower: "350W (Peak 650W)",
    battery: "36V 10.4Ah (374 Wh)",
    weightKg: 13.7,
    tire: '8.5" Pneumatic',
    category: "Compact",
  },

  // Apollo
  {
    id: "apollo-city-pro",
    brand: "Apollo",
    model: "Apollo City Pro",
    maxSpeedKmh: 52,
    rangeKm: 69,
    motorPower: "2x 500W (Peak 2400W)",
    battery: "48V 20Ah (960 Wh)",
    weightKg: 29.5,
    tire: '10" Self-Healing Tubeless',
    category: "Commuter",
  },
  {
    id: "apollo-phantom-v4",
    brand: "Apollo",
    model: "Apollo Phantom V4",
    maxSpeedKmh: 66,
    rangeKm: 80,
    motorPower: "2x 1400W (Peak 3200W)",
    battery: "52V 23.4Ah (1216 Wh)",
    weightKg: 35,
    tire: '10" Pneumatic',
    category: "Performance",
  },

  // Lokal / Populer di Indonesia
  {
    id: "selis-neo-scootic",
    brand: "Selis",
    model: "Selis Neo Scootic",
    maxSpeedKmh: 25,
    rangeKm: 30,
    motorPower: "350W",
    battery: "36V 7.8Ah (280 Wh)",
    weightKg: 14,
    tire: '8.5" Solid / Pneumatic',
    category: "Compact",
  },
  {
    id: "exotic-et-hb320",
    brand: "Exotic",
    model: "Exotic ET-HB 320",
    maxSpeedKmh: 25,
    rangeKm: 25,
    motorPower: "350W",
    battery: "36V 7.5Ah (270 Wh)",
    weightKg: 13.5,
    tire: '8.5" Honeycomb Solid',
    category: "Compact",
  },
  {
    id: "custom-other",
    brand: "Lainnya",
    model: "Skuter Elektrik Lainnya / Custom",
    maxSpeedKmh: 25,
    rangeKm: 30,
    motorPower: "350W+",
    battery: "Standard Li-Ion",
    weightKg: 15,
    tire: '8.5" - 10"',
    category: "Commuter",
  },
];

export const SCOOTER_BRANDS: string[] = [
  "Semua",
  ...Array.from(new Set(ELECTRIC_SCOOTERS.map((s) => s.brand))),
];

export const SCOOTER_CATEGORIES: ElectricScooter["category"][] = [
  "Commuter",
  "Performance",
  "Off-Road",
  "Compact",
];

export const CUSTOM_SCOOTER_PREFIX = "custom:";

export function serializeScooterId(scooter: ElectricScooter): string {
  if (scooter.isCustom || scooter.id.startsWith("custom-")) {
    return `${CUSTOM_SCOOTER_PREFIX}${JSON.stringify({
      ...scooter,
      isCustom: true,
    })}`;
  }
  return scooter.id;
}

export function parseCustomScooter(
  id: string | null | undefined
): ElectricScooter | null {
  if (!id || !id.startsWith(CUSTOM_SCOOTER_PREFIX)) return null;
  try {
    const parsed = JSON.parse(id.slice(CUSTOM_SCOOTER_PREFIX.length)) as Partial<ElectricScooter>;
    if (!parsed || typeof parsed.brand !== "string" || typeof parsed.model !== "string") {
      return null;
    }
    return {
      id: typeof parsed.id === "string" ? parsed.id : `custom-${Date.now()}`,
      brand: parsed.brand,
      model: parsed.model,
      maxSpeedKmh: Number(parsed.maxSpeedKmh) || 25,
      rangeKm: Number(parsed.rangeKm) || 30,
      motorPower: parsed.motorPower || "-",
      battery: parsed.battery || "-",
      weightKg: Number(parsed.weightKg) || 15,
      tire: parsed.tire || "-",
      category: SCOOTER_CATEGORIES.includes(parsed.category as ElectricScooter["category"])
        ? (parsed.category as ElectricScooter["category"])
        : "Commuter",
      isCustom: true,
    };
  } catch {
    return null;
  }
}

export function getScooterById(id: string | null | undefined): ElectricScooter | null {
  if (!id) return null;
  const custom = parseCustomScooter(id);
  if (custom) return custom;
  return ELECTRIC_SCOOTERS.find((s) => s.id === id) ?? null;
}
