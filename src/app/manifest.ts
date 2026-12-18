import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "SKUTERRAN — E-Scooter Kick",
    short_name: "SKUTERRAN",
    description:
      "Real-time e-scooter GPS trip tracker with route navigation, monthly leaderboard, and riding statistics.",
    start_url: "/result",
    scope: "/",
    display: "standalone",
    background_color: "#0B0D10",
    theme_color: "#0B0D10",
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
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
