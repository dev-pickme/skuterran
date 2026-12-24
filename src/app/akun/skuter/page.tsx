"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bike,
  Check,
  Loader2,
  Search,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  ELECTRIC_SCOOTERS,
  ElectricScooter,
  getScooterById,
  parseCustomScooter,
  serializeScooterId,
} from "@/data/scooters";
import { mapScooterRow } from "@/lib/scooter-catalog";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";
import { useUserSettings } from "@/hooks/useUserSettings";

export default function PilihSkuterPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";

  const [userId, setUserId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [initialSelectedId, setInitialSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [brandFilter, setBrandFilter] = useState("Semua");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [catalog, setCatalog] = useState<ElectricScooter[]>(ELECTRIC_SCOOTERS);

  useEffect(() => {
    try {
      const localId = localStorage.getItem("skuterran_scooter_id");
      if (localId) {
        const parsedCustom = parseCustomScooter(localId);
        if (parsedCustom) {
          setSelectedId(parsedCustom.id);
          setInitialSelectedId(parsedCustom.id);
        } else {
          setSelectedId(localId);
          setInitialSelectedId(localId);
        }
      }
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
        const { data: rows, error: scootersError } = await supabase
          .from("scooters")
          .select("*")
          .order("brand")
          .order("model");
        if (!scootersError && rows) {
          setCatalog(rows.map((row) => mapScooterRow(row as Record<string, unknown>)));
        }
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const user = session?.user;
        if (!user) return;
        setUserId(user.id);

        const { data: prof } = await supabase
          .from("profiles")
          .select("scooter_id")
          .eq("id", user.id)
          .single();

        if (prof?.scooter_id) {
          const parsedCustom = parseCustomScooter(prof.scooter_id);
          if (parsedCustom) {
            setSelectedId(parsedCustom.id);
            setInitialSelectedId(parsedCustom.id);
          } else {
            setSelectedId(prof.scooter_id);
            setInitialSelectedId(prof.scooter_id);
          }
        }
      } finally {
        setLoading(false);
      }
    };

    void loadCurrentScooter();
  }, []);

  const allScooters = useMemo(() => catalog, [catalog]);

  const brandChips = useMemo(() => {
    return ["Semua", ...new Set(catalog.map((s) => s.brand))];
  }, [catalog]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allScooters.filter((s) => {
      const matchBrand =
        brandFilter === "Semua" ||
        (brandFilter === "Custom" ? Boolean(s.isCustom) : s.brand === brandFilter);
      const matchQuery =
        !q ||
        s.brand.toLowerCase().includes(q) ||
        s.model.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.isCustom && "custom".includes(q));
      return matchBrand && matchQuery;
    });
  }, [allScooters, query, brandFilter]);

  const selectedScooter = useMemo(() => {
    if (!selectedId) return null;
    return (
      allScooters.find((s) => s.id === selectedId) ?? getScooterById(selectedId)
    );
  }, [allScooters, selectedId]);

  const handleConfirmSave = async () => {
    if (!selectedScooter) {
      showToast(
        isEn
          ? "Please select a scooter first."
          : "Pilih salah satu skuter terlebih dahulu.",
        "info"
      );
      return;
    }

    setSaving(true);
    try {
      const storedValue = serializeScooterId(selectedScooter);
      try {
        localStorage.setItem("skuterran_scooter_id", storedValue);
      } catch {
        // Ignore
      }

      if (isSupabaseConfigured() && userId) {
        const supabase = createClient();
        const { error } = await supabase
          .from("profiles")
          .update({ scooter_id: storedValue })
          .eq("id", userId);
        if (error) {
          showToast(error.message, "error");
          return;
        }
      }

      showToast(
        isEn
          ? `Scooter "${selectedScooter.brand} ${selectedScooter.model}" saved.`
          : `Skuter "${selectedScooter.brand} ${selectedScooter.model}" disimpan.`,
        "success"
      );
      router.push("/akun");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell hideNav>
      <div className="page-section-stack min-w-0 pb-16">
        <PageHeader
          backHref="/akun"
          backLabel={isEn ? "Back to Account" : "Kembali ke Akun"}
          title={isEn ? "Choose Scooter" : "Pilih Skuter"}
        />

        {/* Search & Brand Filter */}
        <div className="page-search-container min-w-0 space-y-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#768190]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isEn
                  ? "Search scooter brand or model..."
                  : "Cari merk atau model skuter..."
              }
              className="w-full rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] py-2.5 pl-9 pr-3 text-xs text-[#1C1C1E] placeholder-[#768190] focus:border-[#37BD6B] focus:outline-none"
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
            {brandChips.map((brand) => {
              const active = brandFilter === brand;
              return (
                <button
                  key={brand}
                  type="button"
                  onClick={() => setBrandFilter(brand)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#37BD6B] text-white"
                      : "border border-[#E0E5E9] bg-[#FAFAFA] text-[#768190] hover:text-[#1C1C1E]"
                  }`}
                >
                  {brand === "Semua" && isEn ? "All" : brand}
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
                className="h-24 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-8 text-center space-y-3">
            <p className="text-xs text-[#768190]">
              {isEn
                ? "No scooters found. Try another keyword."
                : "Skuter tidak ditemukan. Coba kata kunci lain."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((scooter) => {
              const isSelected = scooter.id === selectedId;
              const details = [
                { label: isEn ? "Speed" : "Kecepatan", value: `${scooter.maxSpeedKmh} km/h` },
                { label: isEn ? "Range" : "Jarak", value: `${scooter.rangeKm} km` },
                { label: "Motor", value: scooter.motorPower },
                { label: isEn ? "Battery" : "Baterai", value: scooter.battery },
                { label: isEn ? "Weight" : "Berat", value: `${scooter.weightKg} kg` },
                { label: isEn ? "Tire" : "Ban", value: scooter.tire },
              ];
              return (
                <div
                  key={scooter.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(scooter.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(scooter.id);
                    }
                  }}
                  className={`w-full cursor-pointer rounded-2xl border p-3 text-left transition-colors ${
                    isSelected
                      ? "border-[#37BD6B] bg-[#37BD6B]/10"
                      : "border-[#E0E5E9] bg-[#FFFFFF] hover:border-[#37BD6B]/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="line-clamp-2 text-sm font-bold leading-[18px] text-[#1C1C1E]">
                        {scooter.model}
                      </h2>
                      <p className="mt-0.5 truncate text-[11px] leading-4 text-[#37BD6B]">
                        {scooter.brand} · {scooter.category}
                      </p>
                    </div>

                    {isSelected && (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#37BD6B] text-white">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex min-h-[112px] items-center gap-2.5 rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-2">
                    <div className="flex aspect-square w-[80px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white">
                      {scooter.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={scooter.imageUrl}
                          alt={`${scooter.brand} ${scooter.model}`}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <Bike className="h-8 w-8 text-[#929AA5]" />
                      )}
                    </div>
                    <dl className="min-w-0 flex-1 space-y-0.5">
                      {details.map((detail) => (
                        <div
                          key={detail.label}
                          className="flex min-w-0 items-baseline gap-1 text-[10px] leading-[14px]"
                        >
                          <dt className="shrink-0 text-[#768190]">
                            {detail.label}
                          </dt>
                          <dd
                            className="min-w-0 truncate font-semibold text-[#1C1C1E]"
                            title={detail.value}
                          >
                            {detail.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Fixed Save Changes Button — matched to screen/container width */}
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[550] mx-auto w-full max-w-[402px] bg-[#F3F5F7]/95 px-[var(--page-gutter)] pb-[max(16px,calc(env(safe-area-inset-bottom)+4px))] pt-3 backdrop-blur-sm">
          <button
            type="button"
            disabled={!selectedScooter || selectedId === initialSelectedId || saving}
            onClick={() => void handleConfirmSave()}
            className="pointer-events-auto flex h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#37BD6B] px-5 text-xs font-bold text-white shadow-sm transition-colors disabled:cursor-not-allowed disabled:bg-[#E7EAEE] disabled:text-[#768190]"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            <span>{isEn ? "Save Changes" : "Simpan Perubahan"}</span>
          </button>
        </div>
      </div>

    </AppShell>
  );
}
