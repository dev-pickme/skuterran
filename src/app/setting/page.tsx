"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { AccountSettingsPanel } from "@/components/akun/AccountSettingsPanel";
import { useUserSettings } from "@/hooks/useUserSettings";

export default function SettingPage() {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";

  return (
    <AppShell hideNav>
      <div className="page-section-stack">
        <PageHeader
          backHref="/akun"
          backLabel={isEn ? "Back to Account" : "Kembali ke Akun"}
          title={isEn ? "Settings" : "Pengaturan"}
        />

        <AccountSettingsPanel />
      </div>
    </AppShell>
  );
}
