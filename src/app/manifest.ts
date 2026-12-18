import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SKUTERRAN — E-Scooter Kick",
    short_name: "SKUTERRAN",
    description:
      "Real-time e-scooter GPS trip tracker with route navigation and riding statistics.",
    start_url: "/result",
    display: "standalone",
    background_color: "#0B0D10",
    theme_color: "#0B0D10",
    orientation: "portrait",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
