"use client";

import Link from "next/link";
import { Check, MapPin, Pencil, Plus, Trash2, X } from "lucide-react";
import type { ScooterParkingSpot } from "@/components/map/SparkParkingMap";

interface Props {
  spots: ScooterParkingSpot[];
  selected: ScooterParkingSpot | null;
  query: string;
  onQuery: (value: string) => void;
  onSelect: (spot: ScooterParkingSpot) => void;
  onRecenter: () => void;
  onRoute: (spot: ScooterParkingSpot) => void;
  canAddParking: boolean;
  onAddParking: () => void;
  canEditSelected: boolean;
  isAdmin: boolean;
  onEditSelected: () => void;
  onDeleteSelected: () => void;
  editingSelected: boolean;
  nameDraft: string;
  addressDraft: string;
  onNameDraft: (value: string) => void;
  onAddressDraft: (value: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  savingEdit: boolean;
  isEn: boolean;
  loading: boolean;
  filters: readonly string[];
  onToggleFilter: (filter: string) => void;
}

const FILTERS = ["Indoor", "Charger", "Free"] as const;

export function SparkExplorerPanel({
  spots, selected, query, onQuery, onSelect, onRecenter, onRoute,
  canAddParking, onAddParking, canEditSelected, isAdmin, onEditSelected,
  onDeleteSelected, editingSelected, nameDraft, addressDraft, onNameDraft,
  onAddressDraft, onSaveEdit, onCancelEdit, savingEdit, isEn, loading, filters,
  onToggleFilter,
}: Props) {
  const needle = query.trim().toLocaleLowerCase();
  const matches = spots.filter((spot) =>
    !needle || (String(spot.name || "") + " " + spot.address).toLocaleLowerCase().includes(needle)
  );
  const results = selected
    ? [selected, ...matches.filter((spot) => spot.id !== selected.id)]
    : matches;

  const cardClass = (active: boolean) =>
    "relative w-full rounded-[22px] border p-3 text-left transition-colors " +
    (active ? "border-[#37BD6B] bg-[#F5FBF5]" : "border-transparent bg-[#F5FBF5]");

  const renderSpot = (spot: ScooterParkingSpot) => {
    const active = selected?.id === spot.id;
    const title = spot.name?.trim() || (spot.address.split(",")[0] + " Parking Spot");
    const badges = [
      spot.location_type === "indoor" ? (isEn ? "Indoor" : "Dalam Ruangan") : (isEn ? "Outdoor" : "Luar Ruangan"),
      ...(spot.location_type === "outdoor" && spot.has_canopy ? [isEn ? "Has Canopy" : "Ada Kanopi"] : []),
      ...(spot.charger_available ? ["Charger"] : []),
      ...(spot.free_parking ? ["Free"] : []),
    ];

    if (active && editingSelected) {
      return (
        <article key={spot.id} className={cardClass(active)}>
          <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); onSaveEdit(); }}>
            <label htmlFor="parking-name-edit" className="block text-[11px] font-semibold text-[#596273]">{isEn ? "Location name" : "Nama lokasi"}</label>
            <input id="parking-name-edit" value={nameDraft} onChange={(event) => onNameDraft(event.target.value)} required maxLength={120} className="h-9 w-full rounded-lg border border-[#E0E5E9] bg-white px-2.5 text-xs text-[#1C1C1E] focus:border-[#37BD6B] focus:outline-none" />
            <label htmlFor="parking-address-edit" className="block text-[11px] font-semibold text-[#596273]">{isEn ? "Parking address" : "Alamat parkir"}</label>
            <textarea id="parking-address-edit" value={addressDraft} onChange={(event) => onAddressDraft(event.target.value)} required maxLength={500} rows={2} className="w-full resize-none rounded-lg border border-[#E0E5E9] bg-white p-2.5 text-xs text-[#1C1C1E] focus:border-[#37BD6B] focus:outline-none" />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" disabled={savingEdit} onClick={onCancelEdit} className="h-8 rounded-lg border border-[#E0E5E9] px-3 text-xs font-semibold text-[#596273]">{isEn ? "Cancel" : "Batal"}</button>
              <button type="submit" disabled={savingEdit || !nameDraft.trim() || !addressDraft.trim()} className="h-8 rounded-lg bg-[#37BD6B] px-3 text-xs font-bold text-white disabled:opacity-50">{savingEdit ? (isEn ? "Saving…" : "Menyimpan…") : (isEn ? "Save" : "Simpan")}</button>
            </div>
          </form>
        </article>
      );
    }

    return (
      <article key={spot.id} className={cardClass(active)}>
        <button type="button" aria-pressed={active} onClick={() => onSelect(spot)} className="flex w-full items-start gap-3 text-left">
          {spot.photos?.[0]
            ? <img src={spot.photos[0]} alt="" loading="lazy" className="h-[70px] w-[70px] shrink-0 rounded-[14px] object-cover" />
            : <span className="flex h-[70px] w-[70px] shrink-0 items-center justify-center rounded-[14px] bg-white"><MapPin className="h-6 w-6 text-[#37BD6B]" /></span>}
          <span className="min-w-0 flex-1">
            <span className="block truncate pr-1 text-sm font-bold leading-[18px] text-[#1C1C1E]">{title}</span>
            <span className="mt-1 block truncate text-xs leading-4 text-[#929AA5]">{spot.address}</span>
            <span className="mt-3 flex flex-wrap gap-1.5">
              {badges.map((badge) => <span key={badge} className={"inline-flex min-h-[22px] items-center rounded-full border border-[#37BD6B] px-2.5 text-[10px] leading-none " + (active ? "bg-[#CDEFD9] font-bold text-[#37BD6B]" : "bg-[#DDF4E5] font-normal text-[#37BD6B]")}>{badge}</span>)}
            </span>
          </span>
        </button>
        {active && (canEditSelected || isAdmin) && (
          <div className="absolute right-2 top-2 flex gap-1">
            {canEditSelected && <button type="button" onClick={onEditSelected} aria-label={isEn ? "Edit parking location" : "Edit lokasi parkir"} className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-[#596273] shadow-sm"><Pencil className="h-3.5 w-3.5" /></button>}
            {isAdmin && <button type="button" onClick={onDeleteSelected} aria-label={isEn ? "Delete parking location" : "Hapus lokasi parkir"} className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-[#FF625D] shadow-sm"><Trash2 className="h-3.5 w-3.5" /></button>}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="page-gutter pointer-events-none absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+30px)] z-[700]">
      <div className="relative mx-auto w-full max-w-lg">
        <Link href="/home" aria-label={isEn ? "Back to Home" : "Kembali ke Home"} className="pointer-events-auto absolute -top-14 left-0 flex h-11 w-11 items-center justify-center rounded-xl shadow-[0_4px_4px_#929aa50d]">
          <img src="/figma/spark-refresh/back.svg" alt="" width="52" height="52" className="absolute -left-1 top-0 max-w-none" />
        </Link>
        <button type="button" onClick={onRecenter} aria-label={isEn ? "Recenter map" : "Pusatkan lokasi"} className="pointer-events-auto absolute -top-14 right-0 flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-[0_4px_4px_#929aa50d]">
          <img src="/figma/tracking-recenter-active.svg" alt="" width="24" height="24" />
        </button>

        <section aria-label={isEn ? "Parking spots" : "Lokasi parkir"} className="pointer-events-auto flex h-[min(420px,42.5dvh)] flex-col gap-[18px] rounded-[22px] bg-white p-3 shadow-[0_4px_4px_#929aa50d]">
          <div className="flex h-[42px] shrink-0 items-center gap-2 rounded-full border border-[#F0F2F4] bg-white px-3.5 shadow-[0_4px_8px_#929aa50d]">
            <img src="/figma/spark-refresh/search.svg" alt="" width="24" height="24" />
            <input value={query} onChange={(event) => onQuery(event.target.value)} aria-label={isEn ? "Search Parking Spot" : "Cari lokasi parkir"} placeholder={isEn ? "Search Parking Spot" : "Cari lokasi parkir"} className="min-w-0 flex-1 bg-transparent text-sm text-[#1C1C1E] placeholder:text-[#929AA5] focus:outline-none" />
            {query && <button type="button" onClick={() => onQuery("")} aria-label={isEn ? "Clear search" : "Hapus pencarian"} className="flex h-7 w-7 shrink-0 items-center justify-center text-[#1C1C1E]"><X className="h-4 w-4" /></button>}
          </div>

          <div role="group" aria-label={isEn ? "Parking filters" : "Filter parkir"} className="flex shrink-0 gap-2 overflow-x-auto no-scrollbar">
            {FILTERS.map((filter) => {
              const active = filters.includes(filter);
              return <button key={filter} type="button" aria-pressed={active} onClick={() => onToggleFilter(filter)} className={"inline-flex h-[23px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold " + (active ? "border-[#37BD6B] bg-[#E0F4E7] text-[#37BD6B]" : "border-[#929AA5] bg-white text-[#929AA5]")}>{filter}{active && <Check className="h-3.5 w-3.5" />}</button>;
            })}
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain">
            {loading ? <p className="p-3 text-xs text-[#929AA5]">{isEn ? "Loading parking spots…" : "Memuat lokasi parkir…"}</p>
              : results.length === 0 ? <p className="p-3 text-xs text-[#929AA5]">{isEn ? "No parking spots found." : "Lokasi parkir tidak ditemukan."}</p>
                : results.map(renderSpot)}
          </div>

          {(canAddParking || selected) && <div className={"grid shrink-0 gap-2 " + (canAddParking && selected ? "grid-cols-2" : "grid-cols-1")}>
            {canAddParking && <button type="button" onClick={onAddParking} className="flex h-[43px] items-center justify-center gap-2 rounded-[13px] bg-[#8357E5] px-2 text-xs font-bold text-white"><Plus className="h-5 w-5" />{isEn ? "Add Parking Spot" : "Add Parking Spot"}</button>}
            {selected && <button type="button" onClick={() => onRoute(selected)} className="flex h-[43px] items-center justify-center gap-2 rounded-[13px] bg-[#37BD6B] px-2 text-xs font-bold text-white"><img src="/figma/tracking-start.svg" alt="" width="24" height="24" className="brightness-0 invert" />{isEn ? "Route Here" : "Route Here"}</button>}
          </div>}
        </section>
      </div>
    </div>
  );
}
