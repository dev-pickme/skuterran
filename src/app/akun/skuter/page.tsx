"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Battery,
  Check,
  Gauge,
  Loader2,
  Plus,
  Search,
  Trash2,
  Weight,
  X,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  ELECTRIC_SCOOTERS,
  ElectricScooter,
  SCOOTER_BRANDS,
  SCOOTER_CATEGORIES,
  getScooterById,
  parseCustomScooter,
  serializeScooterId,
} from "@/data/scooters";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";
import { useUserSettings } from "@/hooks/useUserSettings";

const CUSTOM_SCOOTERS_KEY = "skuterran_custom_scooters";

function loadStoredCustomScooters(): ElectricScooter[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SCOOTERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((s) => ({ ...s, isCustom: true }));
  } catch {
    return [];
  }
}

function saveStoredCustomScooters(list: ElectricScooter[]) {
  try {
    localStorage.setItem(CUSTOM_SCOOTERS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export default function PilihSkuterPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";

  const [userId, setUserId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [customScooters, setCustomScooters] = useState<ElectricScooter[]>([]);
  const [query, setQuery] = useState("");
  const [brandFilter, setBrandFilter] = useState("Semua");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Add Custom Modal state
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customBrand, setCustomBrand] = useState("");
  const [customModel, setCustomModel] = useState("");
  const [customCategory, setCustomCategory] =
    useState<ElectricScooter["category"]>("Commuter");
  const [customMaxSpeed, setCustomMaxSpeed] = useState("25");
  const [customRange, setCustomRange] = useState("40");
  const [customMotorPower, setCustomMotorPower] = useState("");
  const [customBattery, setCustomBattery] = useState("");
  const [customWeight, setCustomWeight] = useState("16");
  const [customTire, setCustomTire] = useState("");

  useEffect(() => {
    const storedCustom = loadStoredCustomScooters();
    setCustomScooters(storedCustom);

    try {
      const localId = localStorage.getItem("skuterran_scooter_id");
      if (localId) {
        const parsedCustom = parseCustomScooter(localId);
        if (parsedCustom) {
          setSelectedId(parsedCustom.id);
          if (!storedCustom.some((c) => c.id === parsedCustom.id)) {
            const merged = [parsedCustom, ...storedCustom];
            setCustomScooters(merged);
            saveStoredCustomScooters(merged);
          }
        } else {
          setSelectedId(localId);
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
          const parsedCustom = parseCustomScooter(prof.scooter_id);
          if (parsedCustom) {
            setSelectedId(parsedCustom.id);
            setCustomScooters((prev) => {
              if (prev.some((c) => c.id === parsedCustom.id)) return prev;
              const merged = [parsedCustom, ...prev];
              saveStoredCustomScooters(merged);
              return merged;
            });
          } else {
            setSelectedId(prof.scooter_id);
          }
        }
      } finally {
        setLoading(false);
      }
    };

    void loadCurrentScooter();
  }, []);

  const allScooters = useMemo(
    () => [...customScooters, ...ELECTRIC_SCOOTERS],
    [customScooters]
  );

  const brandChips = useMemo(() => {
    const base = SCOOTER_BRANDS.slice(1);
    return customScooters.length > 0
      ? ["Semua", "Custom", ...base]
      : SCOOTER_BRANDS;
  }, [customScooters.length]);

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

  const resetCustomForm = () => {
    setCustomBrand("");
    setCustomModel("");
    setCustomCategory("Commuter");
    setCustomMaxSpeed("25");
    setCustomRange("40");
    setCustomMotorPower("");
    setCustomBattery("");
    setCustomWeight("16");
    setCustomTire("");
  };

  const handleAddCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const brand = customBrand.trim();
    const model = customModel.trim();
    if (!brand || !model) {
      showToast(
        isEn
          ? "Brand and model are required."
          : "Merk dan model skuter wajib diisi.",
        "error"
      );
      return;
    }

    const newScooter: ElectricScooter = {
      id: `custom-${Date.now()}`,
      brand,
      model,
      category: customCategory,
      maxSpeedKmh: Math.max(1, Number(customMaxSpeed) || 25),
      rangeKm: Math.max(1, Number(customRange) || 30),
      motorPower: customMotorPower.trim() || "-",
      battery: customBattery.trim() || "-",
      weightKg: Math.max(1, Number(customWeight) || 15),
      tire: customTire.trim() || "-",
      isCustom: true,
    };

    const nextList = [newScooter, ...customScooters];
    setCustomScooters(nextList);
    saveStoredCustomScooters(nextList);
    setSelectedId(newScooter.id);
    setBrandFilter("Semua");
    setQuery("");
    setShowCustomModal(false);
    resetCustomForm();
    showToast(
      isEn
        ? `Custom scooter "${brand} ${model}" added. Tap Save Changes to apply.`
        : `Skuter custom "${brand} ${model}" ditambahkan. Tekan Simpan Perubahan.`,
      "success"
    );
  };

  const handleDeleteCustom = (
    e: React.MouseEvent,
    scooterId: string
  ) => {
    e.stopPropagation();
    const nextList = customScooters.filter((s) => s.id !== scooterId);
    setCustomScooters(nextList);
    saveStoredCustomScooters(nextList);
    if (selectedId === scooterId) {
      setSelectedId(null);
    }
    showToast(
      isEn ? "Custom scooter removed." : "Skuter custom dihapus.",
      "info"
    );
  };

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
    <AppShell>
      <div className="min-w-0 space-y-4 pb-20">
        <PageHeader
          backHref="/akun"
          backLabel={isEn ? "Back to Account" : "Kembali ke Akun"}
          title={isEn ? "Choose Scooter" : "Pilih Skuter"}
          right={
            <button
              type="button"
              onClick={() => setShowCustomModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#B8F36B]/50 bg-[#B8F36B]/10 px-3 py-2 text-xs font-bold text-[#B8F36B] transition-colors hover:bg-[#B8F36B]/20"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Custom</span>
            </button>
          }
        />

        {/* Search & Brand Filter */}
        <div className="min-w-0 space-y-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#929AA5]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isEn
                  ? "Search scooter brand or model..."
                  : "Cari merk atau model skuter..."
              }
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
            {brandChips.map((brand) => {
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
                className="h-24 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-8 text-center space-y-3">
            <p className="text-xs text-[#929AA5]">
              {isEn
                ? "No scooters found. Try another keyword or add a custom scooter."
                : "Skuter tidak ditemukan. Coba kata kunci lain atau tambahkan skuter custom."}
            </p>
            <button
              type="button"
              onClick={() => setShowCustomModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#B8F36B] px-3.5 py-2 text-xs font-bold text-[#B8F36B] hover:bg-[#B8F36B]/10"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Custom</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((scooter) => {
              const isSelected = scooter.id === selectedId;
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
                  className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition-colors ${
                    isSelected
                      ? "border-[#B8F36B] bg-[#B8F36B]/10"
                      : "border-[#282E38] bg-[#15191F] hover:border-[#3A4250]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-[#1C222B] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#B8F36B]">
                          {scooter.brand}
                        </span>
                        {scooter.isCustom && (
                          <span className="rounded-md bg-[#B8F36B] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0B0D10]">
                            Custom
                          </span>
                        )}
                        <span className="text-[11px] text-[#929AA5]">
                          {scooter.category}
                        </span>
                      </div>
                      <p className="mt-1 text-sm sm:text-base font-bold text-[#F5F7FA]">
                        {scooter.model}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {scooter.isCustom && (
                        <button
                          type="button"
                          onClick={(e) => handleDeleteCustom(e, scooter.id)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#929AA5] hover:bg-[#F06464]/15 hover:text-[#F06464]"
                          aria-label={isEn ? "Delete custom scooter" : "Hapus skuter custom"}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {isSelected && (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#B8F36B] text-[#0B0D10]">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </div>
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
                </div>
              );
            })}
          </div>
        )}

        {/* Fixed Save / Konfirmasi Bar above mobile floating navbar */}
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+6.75rem)] md:bottom-6 z-[550] px-3.5 sm:px-6">
          <div className="pointer-events-auto mx-auto flex w-full max-w-4xl items-center justify-between gap-3 rounded-2xl border border-[#282E38] bg-[#15191F]/95 p-3 shadow-xl backdrop-blur-md">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-[10px] uppercase tracking-wider text-[#929AA5]">
                  {isEn ? "Selected Scooter" : "Skuter Terpilih"}
                </p>
                {selectedScooter?.isCustom && (
                  <span className="rounded bg-[#B8F36B] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#0B0D10]">
                    Custom
                  </span>
                )}
              </div>
              <p className="truncate text-xs sm:text-sm font-bold text-[#F5F7FA]">
                {selectedScooter
                  ? `${selectedScooter.brand} ${selectedScooter.model}`
                  : isEn
                    ? "Not selected"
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
              <span>{isEn ? "Save Changes" : "Simpan Perubahan"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Add Custom Scooter Modal */}
      {showCustomModal && (
        <div className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleAddCustomSubmit}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#282E38] bg-[#15191F] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-[#F5F7FA]">
                  {isEn ? "Add Custom Scooter" : "Tambah Skuter Custom"}
                </h3>
                <span className="rounded-md bg-[#B8F36B] px-2 py-0.5 text-[10px] font-bold uppercase text-[#0B0D10]">
                  Custom
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-[#929AA5] hover:bg-[#1C222B] hover:text-[#F5F7FA]"
                aria-label={isEn ? "Close" : "Tutup"}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#929AA5]">
                  {isEn ? "Brand *" : "Merk *"}
                </span>
                <input
                  type="text"
                  required
                  value={customBrand}
                  onChange={(e) => setCustomBrand(e.target.value)}
                  placeholder="e.g. Kaabo, Xiaomi"
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] placeholder-[#929AA5]/60 focus:border-[#B8F36B] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#929AA5]">
                  {isEn ? "Model *" : "Model *"}
                </span>
                <input
                  type="text"
                  required
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  placeholder="e.g. Mantis King GT"
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] placeholder-[#929AA5]/60 focus:border-[#B8F36B] focus:outline-none"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-[#929AA5]">
                  {isEn ? "Category" : "Kategori"}
                </span>
                <select
                  value={customCategory}
                  onChange={(e) =>
                    setCustomCategory(
                      e.target.value as ElectricScooter["category"]
                    )
                  }
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none"
                >
                  {SCOOTER_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#929AA5]">
                  {isEn ? "Max Speed (km/h)" : "Kecepatan Maks (km/h)"}
                </span>
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={customMaxSpeed}
                  onChange={(e) => setCustomMaxSpeed(e.target.value)}
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#929AA5]">
                  {isEn ? "Range (km)" : "Jarak Tempuh (km)"}
                </span>
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={customRange}
                  onChange={(e) => setCustomRange(e.target.value)}
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#929AA5]">
                  {isEn ? "Motor Power" : "Daya Motor"}
                </span>
                <input
                  type="text"
                  value={customMotorPower}
                  onChange={(e) => setCustomMotorPower(e.target.value)}
                  placeholder="e.g. 500W (Peak 940W)"
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] placeholder-[#929AA5]/60 focus:border-[#B8F36B] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#929AA5]">
                  {isEn ? "Battery" : "Baterai"}
                </span>
                <input
                  type="text"
                  value={customBattery}
                  onChange={(e) => setCustomBattery(e.target.value)}
                  placeholder="e.g. 48V 15Ah"
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] placeholder-[#929AA5]/60 focus:border-[#B8F36B] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#929AA5]">
                  {isEn ? "Weight (kg)" : "Berat (kg)"}
                </span>
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={customWeight}
                  onChange={(e) => setCustomWeight(e.target.value)}
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#929AA5]">
                  {isEn ? "Tire" : "Ban"}
                </span>
                <input
                  type="text"
                  value={customTire}
                  onChange={(e) => setCustomTire(e.target.value)}
                  placeholder='e.g. 10" Tubeless'
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] placeholder-[#929AA5]/60 focus:border-[#B8F36B] focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="min-h-[42px] rounded-xl border border-[#282E38] bg-[#1C222B] text-xs font-semibold text-[#F5F7FA] hover:bg-[#232A35]"
              >
                {isEn ? "Cancel" : "Batal"}
              </button>
              <button
                type="submit"
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#B8F36B] text-xs font-bold text-[#0B0D10] hover:bg-[#A6E355]"
              >
                <Plus className="h-4 w-4" />
                <span>{isEn ? "Add Scooter" : "Tambah Skuter"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
