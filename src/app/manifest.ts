import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "SKUTERRAN — E-Scooter Kick",
    short_name: "SKUTERRAN",
    description:
      "Real-time e-scooter GPS trip tracker with route navigation, monthly leaderboard, and riding statistics.",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    background_color: "#F3F5F7",
    theme_color: "#FFFFFF",
    orientation: "portrait",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
