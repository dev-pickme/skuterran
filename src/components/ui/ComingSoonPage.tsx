"use client";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { useUserSettings } from "@/hooks/useUserSettings";

export function ComingSoonPage({ feature, icon }: { feature: string; icon: string }) {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";

  return (
    <AppShell hideMobileNav>
      <PageHeader backHref="/home" backLabel={isEn ? "Back to Home" : "Kembali ke Home"} title={feature} />
      <div className="flex min-h-[60dvh] flex-col items-center justify-center text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={icon} alt="" width="24" height="24" className="mb-6" />
        <h2 className="text-2xl font-bold text-[#F5F7FA]">{isEn ? "Coming Soon" : "Segera Hadir"}</h2>
        <p className="mt-2 max-w-xs text-sm text-[#929AA5]">
          {isEn ? `${feature} is on the way.` : `Fitur ${feature} sedang disiapkan.`}
        </p>
      </div>
    </AppShell>
  );
}
