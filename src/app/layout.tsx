import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";
import { PwaInstallProvider } from "@/components/pwa/PwaInstallProvider";
import { TrackingProvider } from "@/components/tracking/TrackingProvider";
import { SplashScreen } from "@/components/ui/SplashScreen";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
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
    <html lang="en" className={`${inter.variable} dark`}>
      <body className="min-h-screen bg-[#0B0D10] text-[#F5F7FA] antialiased selection:bg-[#B8F36B]/30 selection:text-[#B8F36B]">
        <ToastProvider>
          <SplashScreen />
          <PwaInstallProvider>
            <TrackingProvider>{children}</TrackingProvider>
          </PwaInstallProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
