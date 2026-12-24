"use client";

import React, { useEffect, useState } from "react";
import { Shield, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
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

        <section className="rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-4 space-y-3.5">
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

        {canDeleteHistory && confirmDeleteHistory && (
          <div className="page-gutter fixed inset-0 z-[1200] flex items-center justify-center bg-black/75 py-4">
            <div className="w-full max-w-sm rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-6 space-y-4">
              <h3 className="text-lg font-bold text-[#1C1C1E]">
                Delete All History?
              </h3>
              <p className="text-sm text-[#768190]">
                This action will permanently delete all your trip history and
                cannot be undone.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteHistory(false)}
                  className="rounded-xl border border-[#E0E5E9] bg-[#E7EAEE] py-2.5 text-sm font-medium text-[#1C1C1E]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteHistory()}
                  className="rounded-xl bg-[#F06464] py-2.5 text-sm font-semibold text-white"
                >
                  Delete All
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
