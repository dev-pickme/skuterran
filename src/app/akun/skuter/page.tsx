"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Battery,
  Check,
  Gauge,
  Loader2,
  Search,
  Weight,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  ELECTRIC_SCOOTERS,
  SCOOTER_BRANDS,
  getScooterById,
} from "@/data/scooters";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";

export default function PilihSkuterPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [userId, setUserId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [brandFilter, setBrandFilter] = useState("Semua");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    try {
      const localId = localStorage.getItem("skuterran_scooter_id");
      if (localId) setSelectedId(localId);
    } catch {
      // Ignore
    }

    const loadCurrentScooter = async () => {
      if (!isSupabaseConfigured()) {
        setLoading(false);
        return;
      }
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;
        setUserId(user.id);

        const { data: prof } = await supabase
          .from("profiles")
          .select("scooter_id")
          .eq("id", user.id)
          .single();

        if (prof?.scooter_id) {
          setSelectedId(prof.scooter_id);
        }
      } finally {
        setLoading(false);
      }
    };

    void loadCurrentScooter();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ELECTRIC_SCOOTERS.filter((s) => {
      const matchBrand = brandFilter === "Semua" || s.brand === brandFilter;
      const matchQuery =
        !q ||
        s.brand.toLowerCase().includes(q) ||
        s.model.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q);
      return matchBrand && matchQuery;
    });
  }, [query, brandFilter]);

  const selectedScooter = getScooterById(selectedId);

  const handleConfirmSave = async () => {
    if (!selectedScooter) {
      showToast("Pilih salah satu skuter terlebih dahulu.", "info");
      return;
    }

    setSaving(true);
    try {
      try {
        localStorage.setItem("skuterran_scooter_id", selectedScooter.id);
      } catch {
        // Ignore
      }

      if (isSupabaseConfigured() && userId) {
        const supabase = createClient();
        const { error } = await supabase
          .from("profiles")
          .update({ scooter_id: selectedScooter.id })
          .eq("id", userId);
        if (error) {
          showToast(error.message, "error");
          return;
        }
      }

      showToast(
        `Skuter "${selectedScooter.brand} ${selectedScooter.model}" disimpan.`,
        "success"
      );
      router.push("/akun");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="min-w-0 space-y-4 pb-20">
        <PageHeader
          backHref="/akun"
          backLabel="Kembali ke Akun"
          title="Pilih Skuter"
        />

        {/* Search & Brand Filter */}
        <div className="min-w-0 space-y-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#929AA5]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari merk atau model skuter..."
              className="w-full rounded-xl border border-[#282E38] bg-[#15191F] py-2.5 pl-9 pr-3 text-base sm:text-sm text-[#F5F7FA] placeholder-[#929AA5] focus:border-[#B8F36B] focus:outline-none"
            />
          </div>

          <div
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
            className="flex w-full max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto touch-pan-x overscroll-x-contain no-scrollbar pb-0.5"
          >
            {SCOOTER_BRANDS.map((brand) => {
              const active = brandFilter === brand;
              return (
                <button
                  key={brand}
                  type="button"
                  onClick={() => setBrandFilter(brand)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#B8F36B] text-[#0B0D10]"
                      : "border border-[#282E38] bg-[#15191F] text-[#929AA5] hover:text-[#F5F7FA]"
                  }`}
                >
                  {brand}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scooter List */}
        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-8 text-center text-xs text-[#929AA5]">
            Skuter tidak ditemukan. Coba kata kunci lain.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((scooter) => {
              const isSelected = scooter.id === selectedId;
              return (
                <button
                  key={scooter.id}
                  type="button"
                  onClick={() => setSelectedId(scooter.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                    isSelected
                      ? "border-[#B8F36B] bg-[#B8F36B]/10"
                      : "border-[#282E38] bg-[#15191F] hover:border-[#3A4250]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#1C222B] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#B8F36B]">
                          {scooter.brand}
                        </span>
                        <span className="text-[11px] text-[#929AA5]">
                          {scooter.category}
                        </span>
                      </div>
                      <p className="mt-1 text-sm sm:text-base font-bold text-[#F5F7FA]">
                        {scooter.model}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#B8F36B] text-[#0B0D10]">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px] text-[#929AA5] sm:grid-cols-4">
                    <span className="inline-flex items-center gap-1">
                      <Gauge className="h-3 w-3 text-[#B8F36B]" />
                      {scooter.maxSpeedKmh} km/h
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Zap className="h-3 w-3 text-[#B8F36B]" />
                      {scooter.rangeKm} km
                    </span>
                    <span className="inline-flex items-center gap-1 truncate">
                      <Battery className="h-3 w-3 shrink-0 text-[#B8F36B]" />
                      <span className="truncate">{scooter.motorPower}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Weight className="h-3 w-3 text-[#B8F36B]" />
                      {scooter.weightKg} kg
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Fixed Save / Konfirmasi Bar above mobile floating navbar */}
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+6.75rem)] md:bottom-6 z-[550] px-3.5 sm:px-6">
          <div className="pointer-events-auto mx-auto flex w-full max-w-4xl items-center justify-between gap-3 rounded-2xl border border-[#282E38] bg-[#15191F]/95 p-3 shadow-xl backdrop-blur-md">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-[#929AA5]">
                Skuter Terpilih
              </p>
              <p className="truncate text-xs sm:text-sm font-bold text-[#F5F7FA]">
                {selectedScooter
                  ? `${selectedScooter.brand} ${selectedScooter.model}`
                  : "Belum dipilih"}
              </p>
            </div>
            <button
              type="button"
              disabled={!selectedScooter || saving}
              onClick={() => void handleConfirmSave()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#B8F36B] px-4 py-2.5 text-xs font-bold text-[#0B0D10] transition-colors hover:bg-[#A6E355] disabled:opacity-40"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>Simpan Perubahan</span>
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
