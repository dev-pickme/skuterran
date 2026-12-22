import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";
import { PwaInstallProvider } from "@/components/pwa/PwaInstallProvider";
import { TrackingProvider } from "@/components/tracking/TrackingProvider";
import { UserPresenceProvider } from "@/components/presence/UserPresenceProvider";
import { SplashScreen } from "@/components/ui/SplashScreen";

const montserrat = localFont({
  src: [
    { path: "./fonts/montserrat-400.ttf", weight: "400", style: "normal" },
    { path: "./fonts/montserrat-600.ttf", weight: "600", style: "normal" },
    { path: "./fonts/montserrat-700.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SKUTERRAN — E-Scooter Kick GPS Tracker",
  description:
    "Aplikasi web pelacakan aktivitas e-scooter real-time dengan GPS, peta interaktif OpenStreetMap, dan riwayat perjalanan.",
  applicationName: "SKUTERRAN",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SKUTERRAN",
  },
};

export const viewport: Viewport = {
  themeColor: "#0B0D10",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${montserrat.variable} dark`}>
      <body className="min-h-screen bg-[#0B0D10] text-[#F5F7FA] antialiased selection:bg-[#B6FF29]/30 selection:text-[#B6FF29]">
        <div className="portrait-only-overlay" role="status" aria-live="polite">
          <span className="portrait-only-overlay__icon" aria-hidden="true">↻</span>
          <p className="portrait-only-overlay__title">Gunakan mode portrait</p>
          <p className="portrait-only-overlay__body">SKUTERRAN dirancang untuk tampilan mobile vertikal. Putar kembali perangkat Anda untuk melanjutkan.</p>
        </div>
        <ToastProvider>
          <SplashScreen />
          <PwaInstallProvider>
            <UserPresenceProvider>
              <TrackingProvider>{children}</TrackingProvider>
            </UserPresenceProvider>
          </PwaInstallProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
