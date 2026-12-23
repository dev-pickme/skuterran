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
  themeColor: "#FFFFFF",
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
    <html lang="en" className={`${montserrat.variable} light`}>
      <body className="min-h-screen bg-[#F3F5F7] text-[#1C1C1E] antialiased selection:bg-[#37BD6B]/30 selection:text-[#37BD6B]">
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
