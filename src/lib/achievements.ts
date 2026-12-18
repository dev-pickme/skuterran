export interface AchievementItem {
  id: string;
  title: string;
  desc: string;
  unlocked: boolean;
  progressText: string;
  progressPct: number;
}

export function getAchievements(params: {
  totalDistM: number;
  totalDurS: number;
  tripCount: number;
  maxSpeedKmh: number;
  isEn: boolean;
}): AchievementItem[] {
  const { totalDistM, totalDurS, tripCount, maxSpeedKmh, isEn } = params;
  const distKm = totalDistM / 1000;
  const durMin = Math.floor(totalDurS / 60);

  const pct = (current: number, target: number) =>
    Math.min(100, Math.round((current / target) * 100));

  return [
    {
      id: "first-ride",
      title: isEn ? "First Ride" : "Perjalanan Pertama",
      desc: isEn ? "Complete your 1st trip" : "Selesaikan 1 perjalanan",
      unlocked: tripCount >= 1,
      progressText: `${Math.min(tripCount, 1)} / 1 ${isEn ? "trip" : "perjalanan"}`,
      progressPct: pct(tripCount, 1),
    },
    {
      id: "10km-rider",
      title: "10 KM Rider",
      desc: isEn ? "Ride 10 KM total" : "Tempuh total 10 KM",
      unlocked: totalDistM >= 10000,
      progressText: `${Math.min(distKm, 10).toFixed(1)} / 10 KM`,
      progressPct: pct(distKm, 10),
    },
    {
      id: "50km-explorer",
      title: "50 KM Explorer",
      desc: isEn ? "Ride 50 KM total" : "Tempuh total 50 KM",
      unlocked: totalDistM >= 50000,
      progressText: `${Math.min(distKm, 50).toFixed(1)} / 50 KM`,
      progressPct: pct(distKm, 50),
    },
    {
      id: "100km-century",
      title: "100 KM Century",
      desc: isEn ? "Ride 100 KM total" : "Tempuh total 100 KM",
      unlocked: totalDistM >= 100000,
      progressText: `${Math.min(distKm, 100).toFixed(1)} / 100 KM`,
      progressPct: pct(distKm, 100),
    },
    {
      id: "250km-voyager",
      title: "250 KM Voyager",
      desc: isEn ? "Ride 250 KM total" : "Tempuh total 250 KM",
      unlocked: totalDistM >= 250000,
      progressText: `${Math.min(distKm, 250).toFixed(1)} / 250 KM`,
      progressPct: pct(distKm, 250),
    },
    {
      id: "consistent-rider",
      title: isEn ? "Consistent Rider" : "Pengendara Rutin",
      desc: isEn ? "Complete 10 trips" : "Selesaikan 10 perjalanan",
      unlocked: tripCount >= 10,
      progressText: `${Math.min(tripCount, 10)} / 10 ${isEn ? "trips" : "perjalanan"}`,
      progressPct: pct(tripCount, 10),
    },
    {
      id: "25-trips-pro",
      title: "25 Trips Pro",
      desc: isEn ? "Complete 25 trips" : "Selesaikan 25 perjalanan",
      unlocked: tripCount >= 25,
      progressText: `${Math.min(tripCount, 25)} / 25 ${isEn ? "trips" : "perjalanan"}`,
      progressPct: pct(tripCount, 25),
    },
    {
      id: "50-trips-legend",
      title: "50 Trips Legend",
      desc: isEn ? "Complete 50 trips" : "Selesaikan 50 perjalanan",
      unlocked: tripCount >= 50,
      progressText: `${Math.min(tripCount, 50)} / 50 ${isEn ? "trips" : "perjalanan"}`,
      progressPct: pct(tripCount, 50),
    },
    {
      id: "1-hour-club",
      title: isEn ? "1 Hour Club" : "Klub 1 Jam",
      desc: isEn ? "Ride 1 hour total" : "Berkendara total 1 jam",
      unlocked: totalDurS >= 3600,
      progressText: `${Math.min(durMin, 60)} / 60 ${isEn ? "min" : "mnt"}`,
      progressPct: pct(totalDurS, 3600),
    },
    {
      id: "speedster-30",
      title: "Speedster 30+",
      desc: isEn ? "Reach 30 km/h top speed" : "Capai 30 km/jam",
      unlocked: maxSpeedKmh >= 30,
      progressText: `${Math.min(maxSpeedKmh, 30).toFixed(1)} / 30 km/h`,
      progressPct: pct(maxSpeedKmh, 30),
    },
  ];
}
