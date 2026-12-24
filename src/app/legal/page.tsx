"use client";

import { useEffect, useState } from "react";
import { Shield, FileText } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { useUserSettings } from "@/hooks/useUserSettings";

type LegalTab = "privacy" | "terms";

interface LegalSection {
  title: string;
  body: string[];
}

export default function LegalPage() {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const [activeTab, setActiveTab] = useState<LegalTab>("privacy");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "terms") {
      setActiveTab("terms");
    } else if (params.get("tab") === "privacy") {
      setActiveTab("privacy");
    }
  }, []);

  const privacySections: LegalSection[] = isEn
    ? [
        {
          title: "1. Information We Collect",
          body: [
            "Account Data: Email address, username, profile photo, and Google account identifier if you sign in with Google.",
            "Vehicle Data: Selected e-scooter brand and model stored in your profile.",
            "Location & Trip Data: Real-time GPS coordinates, speed, distance, duration, trip routes, and saved addresses (e.g., Home, Office, or custom bookmarks).",
          ],
        },
        {
          title: "2. How We Use Your Data",
          body: [
            "To record, display, and analyze your e-scooter trips, statistics (distance, average/max speed, duration), and achievements.",
            "To provide live map tracking, nearby address recommendations, and route previews.",
            "To maintain your leaderboard ranking and personalize app preferences such as theme, language, and speed units.",
          ],
        },
        {
          title: "3. Data Storage & Security",
          body: [
            "Your account, trip records, saved locations, and profile avatars are stored securely using Supabase (Authentication, PostgreSQL Database, and Storage).",
            "Row-Level Security (RLS) policies ensure that your private trip coordinates, settings, and saved locations can only be accessed and modified by your own authenticated account.",
          ],
        },
        {
          title: "4. Third-Party Map & Routing Services",
          body: [
            "SKUTERRAN uses OpenStreetMap (including Humanitarian map tiles), Nominatim for address search/geocoding, and OSRM for route calculation.",
            "When you search for a destination or request a route, your query and approximate coordinates are sent to these map services strictly to return map tiles, place suggestions, and route geometry.",
          ],
        },
        {
          title: "5. Your Controls & Rights",
          body: [
            "You can update your profile details, change your scooter, and add, edit, or delete saved locations at any time.",
            "You can revoke location permissions via your browser or device settings, though GPS tracking features require location access to function.",
          ],
        },
      ]
    : [
        {
          title: "1. Informasi yang Kami Kumpulkan",
          body: [
            "Data Akun: Alamat email, username, foto profil, dan identitas akun Google jika Anda masuk menggunakan Google.",
            "Data Kendaraan: Merek dan model skuter listrik yang Anda pilih di profil.",
            "Data Lokasi & Perjalanan: Koordinat GPS real-time, kecepatan, jarak, durasi, rute perjalanan, serta alamat tersimpan (seperti Rumah, Kantor, atau bookmark lainnya).",
          ],
        },
        {
          title: "2. Cara Kami Menggunakan Data",
          body: [
            "Untuk merekam, menampilkan, dan menganalisis statistik perjalanan skuter Anda (jarak, kecepatan rata-rata/maksimum, dan durasi) serta pencapaian.",
            "Untuk menyediakan pelacakan peta langsung, rekomendasi lokasi terdekat, dan pratinjau rute tujuan.",
            "Untuk menampilkan peringkat bulanan serta menyimpan preferensi aplikasi seperti tema, bahasa, dan satuan kecepatan.",
          ],
        },
        {
          title: "3. Penyimpanan & Keamanan Data",
          body: [
            "Akun, riwayat perjalanan, alamat tersimpan, dan foto profil Anda disimpan dengan aman menggunakan layanan Supabase (Authentication, Database PostgreSQL, dan Storage).",
            "Kebijakan Row-Level Security (RLS) memastikan bahwa koordinat perjalanan, pengaturan, dan alamat tersimpan Anda hanya dapat diakses dan diubah oleh akun Anda sendiri.",
          ],
        },
        {
          title: "4. Layanan Peta & Rute Pihak Ketiga",
          body: [
            "SKUTERRAN menggunakan OpenStreetMap (termasuk tile peta Humanitarian), Nominatim untuk pencarian alamat/geocoding, dan OSRM untuk perhitungan rute.",
            "Saat Anda mencari tujuan atau membuat rute, kata kunci pencarian dan koordinat Anda dikirimkan ke layanan peta tersebut semata-mata untuk menampilkan peta, saran lokasi, dan jalur rute.",
          ],
        },
        {
          title: "5. Kontrol & Hak Pengguna",
          body: [
            "Anda dapat memperbarui data diri, mengganti skuter, serta menambah, mengubah, atau menghapus alamat tersimpan kapan saja.",
            "Anda dapat mencabut izin lokasi melalui pengaturan browser atau perangkat Anda, namun fitur pelacakan GPS memerlukan akses lokasi agar dapat berfungsi.",
          ],
        },
      ];

  const termsSections: LegalSection[] = isEn
    ? [
        {
          title: "1. Acceptance of Terms",
          body: [
            "By accessing or using SKUTERRAN, you agree to be bound by these Terms of Service and our Privacy Policy.",
          ],
        },
        {
          title: "2. Riding Safety & Disclaimer",
          body: [
            "Always prioritize road safety. Do not operate your phone or interact with the app while actively riding an e-scooter in traffic.",
            "Always wear appropriate safety gear (such as a helmet) and comply with all local traffic laws and e-scooter regulations.",
            "GPS speed, distance, and route estimations depend on device hardware and signal quality; they are provided for informational purposes only and are not a certified speedometer.",
          ],
        },
        {
          title: "3. Account & Acceptable Use",
          body: [
            "You are responsible for keeping your account credentials secure and for all activity under your account.",
            "You agree not to misuse the platform, attempt unauthorized access to other users' data, or overload third-party map and routing endpoints with automated scraping.",
          ],
        },
        {
          title: "4. Service Availability & Changes",
          body: [
            "SKUTERRAN is provided on an 'as is' and 'as available' basis. We may update features, map providers, or these terms from time to time to improve the experience.",
          ],
        },
      ]
    : [
        {
          title: "1. Persetujuan Ketentuan",
          body: [
            "Dengan mengakses atau menggunakan SKUTERRAN, Anda menyetujui untuk terikat oleh Ketentuan Layanan ini serta Kebijakan Privasi kami.",
          ],
        },
        {
          title: "2. Keselamatan Berkendara & Penyangkalan",
          body: [
            "Selalu utamakan keselamatan di jalan. Jangan mengoperasikan ponsel atau berinteraksi dengan aplikasi saat sedang aktif mengendarai skuter listrik di lalu lintas.",
            "Selalu gunakan perlengkapan keselamatan yang sesuai (seperti helm) dan patuhi seluruh peraturan lalu lintas serta regulasi skuter listrik setempat.",
            "Estimasi kecepatan GPS, jarak, dan rute bergantung pada perangkat serta kualitas sinyal; data ini hanya bersifat informatif dan bukan merupakan alat ukur kecepatan tersertifikasi.",
          ],
        },
        {
          title: "3. Akun & Penggunaan yang Wajar",
          body: [
            "Anda bertanggung jawab menjaga kerahasiaan kredensial akun Anda serta seluruh aktivitas yang terjadi di dalamnya.",
            "Anda setuju untuk tidak menyalahgunakan platform, mencoba mengakses data pengguna lain tanpa izin, atau membebani layanan peta dan rute pihak ketiga secara otomatis.",
          ],
        },
        {
          title: "4. Ketersediaan & Pembaruan Layanan",
          body: [
            "SKUTERRAN disediakan sebagaimana adanya ('as is'). Kami dapat memperbarui fitur, penyedia peta, atau ketentuan ini dari waktu ke waktu untuk meningkatkan pengalaman pengguna.",
          ],
        },
      ];

  const activeSections = activeTab === "privacy" ? privacySections : termsSections;

  return (
    <AppShell>
      <div className="page-section-stack">
        <PageHeader
          backHref="/setting"
          backLabel={isEn ? "Back to Settings" : "Kembali ke Pengaturan"}
          title={isEn ? "Privacy & Terms" : "Privasi & Ketentuan"}
        />

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("privacy")}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
              activeTab === "privacy"
                ? "bg-[#37BD6B] text-white"
                : "text-[#768190] hover:text-[#1C1C1E]"
            }`}
          >
            <Shield className="h-3.5 w-3.5 shrink-0" />
            <span>{isEn ? "Privacy Policy" : "Kebijakan Privasi"}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("terms")}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
              activeTab === "terms"
                ? "bg-[#37BD6B] text-white"
                : "text-[#768190] hover:text-[#1C1C1E]"
            }`}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span>{isEn ? "Terms of Service" : "Ketentuan Layanan"}</span>
          </button>
        </div>

        {/* Document Card */}
        <div className="space-y-4 rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-4">
          <div className="border-b border-[#E0E5E9] pb-3">
            <h2 className="text-base font-bold text-[#1C1C1E]">
              {activeTab === "privacy"
                ? isEn
                  ? "SKUTERRAN Privacy Policy"
                  : "Kebijakan Privasi SKUTERRAN"
                : isEn
                  ? "SKUTERRAN Terms of Service"
                  : "Ketentuan Layanan SKUTERRAN"}
            </h2>
            <p className="mt-1 text-xs text-[#768190]">
              {isEn
                ? "E-Scooter Kick GPS Tracker • Last updated 2026"
                : "E-Scooter Kick GPS Tracker • Pembaruan terakhir 2026"}
            </p>
          </div>

          <div className="space-y-4">
            {activeSections.map((section) => (
              <section key={section.title} className="space-y-1.5">
                <h3 className="text-sm font-semibold tracking-wide text-[#37BD6B]">
                  {section.title}
                </h3>
                <ul className="space-y-1.5 text-sm leading-relaxed text-[#768190]">
                  {section.body.map((paragraph, idx) => (
                    <li key={idx}>{paragraph}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
