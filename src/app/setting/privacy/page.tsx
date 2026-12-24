"use client";

import React, { useEffect, useState } from "react";
import { Shield, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { ConfirmDeleteDialog } from "@/components/ui/ConfirmDeleteDialog";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";

export default function PrivacyLocationSettingsPage() {
  const { showToast } = useToast();
  const [canDeleteHistory, setCanDeleteHistory] = useState(false);
  const [confirmDeleteHistory, setConfirmDeleteHistory] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    createClient()
      .auth.getUser()
      .then(({ data: { user } }) => {
        if (!cancelled) {
          setCanDeleteHistory(
            user?.email?.toLowerCase() === "ghffrnyrms@gmail.com"
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDeleteHistory = async () => {
    setConfirmDeleteHistory(false);
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || user.email?.toLowerCase() !== "ghffrnyrms@gmail.com") return;
    const { error } = await supabase
      .from("trips")
      .delete()
      .eq("user_id", user.id);
    if (error) {
      showToast(error.message, "error");
      return;
    }
    showToast("All trip history deleted.", "success");
  };

  return (
    <AppShell hideNav>
      <div className="space-y-4">
        <PageHeader
          backHref="/setting"
          backLabel="Back to Settings"
          title="Privacy & Location"
        />

        <section className="rounded-2xl border border-[#E6EAEF] bg-white p-4 space-y-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1C1E]">
            <Shield className="h-4 w-4 text-[#37BD6B]" />
            <span>Privacy & Location Data</span>
          </div>
          <p className="text-xs leading-relaxed text-[#768190]">
            Your GPS location coordinates and trip history are protected by Row
            Level Security (RLS) and can only be accessed by your own
            authenticated account.
          </p>

          {canDeleteHistory && (
            <button
              type="button"
              onClick={() => setConfirmDeleteHistory(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#F06464]/40 bg-[#F06464]/10 px-4 py-2.5 text-xs font-semibold text-[#F06464] hover:bg-[#F06464]/20"
            >
              <Trash2 className="h-4 w-4" />
              <span>Delete All Trip History</span>
            </button>
          )}
        </section>

        <ConfirmDeleteDialog
          open={Boolean(canDeleteHistory && confirmDeleteHistory)}
          title="Delete All History?"
          message="This action will permanently delete all your trip history and cannot be undone."
          cancelLabel="Cancel"
          confirmLabel="Delete All"
          onCancel={() => setConfirmDeleteHistory(false)}
          onConfirm={() => void handleDeleteHistory()}
        />
      </div>
    </AppShell>
  );
}
