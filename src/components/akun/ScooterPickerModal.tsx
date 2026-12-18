"use client";

import React, { useMemo, useState } from "react";
import { Check, Search, X, Zap, Gauge, Battery, Weight } from "lucide-react";
import {
  ELECTRIC_SCOOTERS,
  SCOOTER_BRANDS,
  type ElectricScooter,
} from "@/data/scooters";

interface ScooterPickerModalProps {
  open: boolean;
  selectedId: string | null | undefined;
  saving?: boolean;
  onClose: () => void;
  onSelect: (scooter: ElectricScooter) => Promise<void> | void;
}

export function ScooterPickerModal({
  open,
  selectedId,
  saving = false,
  onClose,
  onSelect,
}: ScooterPickerModalProps) {
  const [query, setQuery] = useState("");
  const [brandFilter, setBrandFilter] = useState("Semua");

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

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4">
      <div className="flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-2xl sm:rounded-2xl border border-[#282E38] bg-[#15191F] pb-[env(safe-area-inset-bottom)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#282E38] px-4 py-3.5 sm:px-5">
          <div>
            <h3 className="text-base font-bold text-[#F5F7FA]">
              Pilih Skuter Elektrik
            </h3>
            <p className="text-[11px] text-[#929AA5]">
              Pilih merk & model skuter yang Anda gunakan
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#929AA5] hover:bg-[#1C222B] hover:text-[#F5F7FA]"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search + Brand Filter */}
        <div className="space-y-2.5 border-b border-[#282E38] px-4 py-3 sm:px-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#929AA5]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari merk atau model skuter..."
              className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] py-2.5 pl-9 pr-3 text-base sm:text-sm text-[#F5F7FA] placeholder-[#929AA5] focus:border-[#B8F36B] focus:outline-none"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {SCOOTER_BRANDS.map((brand) => {
              const active = brandFilter === brand;
              return (
                <button
                  key={brand}
                  type="button"
                  onClick={() => setBrandFilter(brand)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? "bg-[#B8F36B] text-[#0B0D10]"
                      : "border border-[#282E38] bg-[#0B0D10] text-[#929AA5] hover:text-[#F5F7FA]"
                  }`}
                >
                  {brand}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scooter List */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#929AA5]">
              Skuter tidak ditemukan. Coba kata kunci lain.
            </p>
          ) : (
            filtered.map((scooter) => {
              const isSelected = scooter.id === selectedId;
              return (
                <button
                  key={scooter.id}
                  type="button"
                  disabled={saving}
                  onClick={() => void onSelect(scooter)}
                  className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                    isSelected
                      ? "border-[#B8F36B] bg-[#B8F36B]/10"
                      : "border-[#282E38] bg-[#0B0D10] hover:border-[#3A4250]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#1C222B] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#B8F36B]">
                          {scooter.brand}
                        </span>
                        <span className="text-[10px] text-[#929AA5]">
                          {scooter.category}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-[#F5F7FA]">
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
            })
          )}
        </div>
      </div>
    </div>
  );
}
