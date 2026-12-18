import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";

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
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${inter.variable} dark`}>
      <body className="min-h-screen bg-[#0B0D10] text-[#F5F7FA] antialiased selection:bg-[#B8F36B]/30 selection:text-[#B8F36B]">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
