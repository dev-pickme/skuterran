"use client";

import Link from "next/link";
import { MapPin, Pencil, Trash2 } from "lucide-react";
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
  spots,
  selected,
  query,
  onQuery,
  onSelect,
  onRecenter,
  onRoute,
  canAddParking,
  onAddParking,
  canEditSelected,
  isAdmin,
  onEditSelected,
  onDeleteSelected,
  editingSelected,
  nameDraft,
  addressDraft,
  onNameDraft,
  onAddressDraft,
  onSaveEdit,
  onCancelEdit,
  savingEdit,
  isEn,
  loading,
  filters,
  onToggleFilter,
}: Props) {
  const needle = query.trim().toLocaleLowerCase();
  const matches = spots.filter(
    (spot) =>
      !needle ||
      (String(spot.name || "") + " " + spot.address)
        .toLocaleLowerCase()
        .includes(needle)
  );
  const results = selected
    ? [selected, ...matches.filter((spot) => spot.id !== selected.id)]
    : matches;

  const cardClass = (active: boolean) =>
    `relative w-full rounded-[18px] border p-[12px] text-left shadow-[0px_4px_2px_0px_rgba(146,154,165,0.2)] transition-colors ${
      active
        ? "border-[#37BD6B] bg-[#F6FBF4]"
        : "border-[#E0E5E9] bg-[#FEFFFF]"
    }`;

  const renderSpot = (spot: ScooterParkingSpot) => {
    const active = selected?.id === spot.id;
    const title =
      spot.name?.trim() || spot.address.split(",")[0] + " Parking Spot";
    const badges = [
      spot.location_type === "indoor"
        ? isEn
          ? "Indoor"
          : "Dalam Ruangan"
        : isEn
        ? "Outdoor"
        : "Luar Ruangan",
      ...(spot.location_type === "outdoor" && spot.has_canopy
        ? [isEn ? "Has Canopy" : "Ada Kanopi"]
        : []),
      ...(spot.charger_available ? ["Charger"] : []),
      ...(spot.free_parking ? ["Free"] : []),
    ];

    if (active && editingSelected) {
      return (
        <article key={spot.id} className={cardClass(active)}>
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              onSaveEdit();
            }}
          >
            <label
              htmlFor="parking-name-edit"
              className="block text-[11px] font-semibold text-[#596273]"
            >
              {isEn ? "Location name" : "Nama lokasi"}
            </label>
            <input
              id="parking-name-edit"
              value={nameDraft}
              onChange={(event) => onNameDraft(event.target.value)}
              required
              maxLength={120}
              className="h-9 w-full rounded-lg border border-[#E0E5E9] bg-white px-2.5 text-xs text-[#1C1C1E] focus:border-[#37BD6B] focus:outline-none"
            />
            <label
              htmlFor="parking-address-edit"
              className="block text-[11px] font-semibold text-[#596273]"
            >
              {isEn ? "Parking address" : "Alamat parkir"}
            </label>
            <textarea
              id="parking-address-edit"
              value={addressDraft}
              onChange={(event) => onAddressDraft(event.target.value)}
              required
              maxLength={500}
              rows={2}
              className="w-full resize-none rounded-lg border border-[#E0E5E9] bg-white p-2.5 text-xs text-[#1C1C1E] focus:border-[#37BD6B] focus:outline-none"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={savingEdit}
                onClick={onCancelEdit}
                className="h-8 rounded-lg border border-[#E0E5E9] px-3 text-xs font-semibold text-[#596273]"
              >
                {isEn ? "Cancel" : "Batal"}
              </button>
              <button
                type="submit"
                disabled={
                  savingEdit || !nameDraft.trim() || !addressDraft.trim()
                }
                className="h-8 rounded-lg bg-[#37BD6B] px-3 text-xs font-bold text-white disabled:opacity-50"
              >
                {savingEdit
                  ? isEn
                    ? "Saving…"
                    : "Menyimpan…"
                  : isEn
                  ? "Save"
                  : "Simpan"}
              </button>
            </div>
          </form>
        </article>
      );
    }

    return (
      <article key={spot.id} className={cardClass(active)}>
        <button
          type="button"
          aria-pressed={active}
          onClick={() => onSelect(spot)}
          className="flex w-full min-w-0 items-stretch gap-[12px] text-left"
        >
          {spot.photos?.[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={spot.photos[0]}
              alt=""
              loading="lazy"
              className="h-[70px] w-[70px] shrink-0 rounded-[12px] bg-white object-cover"
            />
          ) : (
            <span className="flex h-[70px] w-[70px] shrink-0 items-center justify-center rounded-[12px] bg-[#F3F5F7]">
              <MapPin className="h-6 w-6 text-[#37BD6B]" />
            </span>
          )}
          <span className="flex min-h-[70px] w-0 min-w-0 flex-1 flex-col justify-between gap-[12px]">
            <span className="flex w-full min-w-0 flex-col gap-[4px]">
              <span className="block w-full overflow-hidden text-ellipsis whitespace-nowrap pr-1 text-[12px] font-bold leading-normal text-[#1C1C1E]">
                {title}
              </span>
              <span className="block w-full overflow-hidden text-ellipsis whitespace-nowrap text-[10px] font-normal leading-normal text-[#929AA5]">
                {spot.address}
              </span>
            </span>
            <span className="flex flex-wrap gap-[4px]">
              {badges.map((badge) => (
                <span
                  key={badge}
                  className={`inline-flex items-center justify-center rounded-[12px] border border-[#37BD6B] bg-[#37BD6B]/20 px-[8px] py-[4px] text-[10px] leading-none text-[#37BD6B] ${
                    active ? "font-bold" : "font-normal"
                  }`}
                >
                  {badge}
                </span>
              ))}
            </span>
          </span>
        </button>
        {active && (canEditSelected || isAdmin) && (
          <div className="absolute right-2.5 top-2.5 flex gap-1">
            {canEditSelected && (
              <button
                type="button"
                onClick={onEditSelected}
                aria-label={isEn ? "Edit parking location" : "Edit lokasi parkir"}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#596273] shadow-sm hover:text-[#1C1C1E]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={onDeleteSelected}
                aria-label={isEn ? "Delete parking location" : "Hapus lokasi parkir"}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#FF625D] shadow-sm"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[700] flex justify-center">
      <div className="pointer-events-auto relative flex max-h-[min(500px,60dvh)] w-full max-w-[402px] flex-col gap-[18px] rounded-tl-[32px] rounded-tr-[32px] bg-[#FEFFFF] px-[24px] pt-[24px] pb-[max(18px,calc(env(safe-area-inset-bottom)+6px))] shadow-[0_-4px_20px_rgba(28,28,30,0.06)]">
        {/* Floating Circular Back Button */}
        <Link
          href="/home"
          aria-label={isEn ? "Back to Home" : "Kembali ke Home"}
          className="absolute bottom-full left-[20px] mb-[16px] block h-[52px] w-[52px] shrink-0 transition-transform active:scale-95"
        >
          <img
            src="/figma/spark/icon-back.svg"
            alt=""
            width={52}
            height={52}
            className="pointer-events-none h-[52px] w-[52px] max-w-none"
          />
        </Link>

        {/* Floating Circular Recenter Button */}
        <button
          type="button"
          onClick={onRecenter}
          aria-label={isEn ? "Recenter map" : "Pusatkan lokasi"}
          className="absolute bottom-full right-[24px] mb-[24px] flex h-[44px] w-[44px] items-center justify-center rounded-[50px] bg-[#FEFFFF] shadow-[0px_4px_4px_0px_rgba(146,154,165,0.2)] transition-transform active:scale-95"
        >
          <img
            src="/figma/spark/icon-recenter.svg"
            alt=""
            width={24}
            height={24}
            className="h-6 w-6"
          />
        </button>

        {/* Search Parking Spot Pill */}
        <div className="flex h-[44px] shrink-0 items-center gap-[6px] rounded-[24px] border border-[#F5F7F9] bg-white px-[12px] py-[8px] shadow-[0px_4px_2px_0px_rgba(146,154,165,0.2)]">
          <img
            src="/figma/spark/icon-search.svg"
            alt=""
            width={24}
            height={24}
            className="h-6 w-6 shrink-0"
          />
          <input
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            aria-label={isEn ? "Search Parking Spot" : "Cari lokasi parkir"}
            placeholder={isEn ? "Search Parking Spot" : "Cari lokasi parkir"}
            className="min-w-0 flex-1 bg-transparent text-[12px] font-normal text-[#14181E] placeholder:text-[#8C939E] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQuery("")}
              aria-label={isEn ? "Clear search" : "Hapus pencarian"}
              className="flex h-6 w-5 shrink-0 items-center justify-center text-[12px] font-normal text-[#14181E]"
            >
              X
            </button>
          )}
        </div>

        {/* Filter Badges */}
        <div
          role="group"
          aria-label={isEn ? "Parking filters" : "Filter parkir"}
          className="flex shrink-0 gap-[8px] overflow-x-auto no-scrollbar"
        >
          {FILTERS.map((filter) => {
            const active = filters.includes(filter);
            return (
              <button
                key={filter}
                type="button"
                aria-pressed={active}
                onClick={() => onToggleFilter(filter)}
                className={`inline-flex shrink-0 items-center justify-center rounded-[24px] border px-[12px] py-[6px] text-[12px] leading-normal transition-colors ${
                  active
                    ? "border-[#37BD6B] bg-[#37BD6B]/15 font-semibold text-[#37BD6B]"
                    : "border-[#E0E5E9] bg-[#FEFFFF] font-normal text-[#929AA5]"
                }`}
              >
                {filter}
              </button>
            );
          })}
        </div>

        {/* Scrollable Parking Spot Cards */}
        <div className="-mx-[4px] flex min-h-0 flex-1 flex-col gap-[8px] overflow-y-auto overscroll-contain px-[4px] pb-[4px] no-scrollbar">
          {loading ? (
            <p className="py-3 text-xs text-[#929AA5]">
              {isEn ? "Loading parking spots…" : "Memuat lokasi parkir…"}
            </p>
          ) : results.length === 0 ? (
            <p className="py-3 text-xs text-[#929AA5]">
              {isEn ? "No parking spots found." : "Lokasi parkir tidak ditemukan."}
            </p>
          ) : (
            results.map(renderSpot)
          )}
        </div>

        {/* Action CTAs */}
        {(canAddParking || selected) && (
          <div
            className={`grid shrink-0 gap-[8px] ${
              canAddParking && selected ? "grid-cols-2" : "grid-cols-1"
            }`}
          >
            {canAddParking && (
              <button
                type="button"
                onClick={onAddParking}
                className="flex h-[42px] min-w-0 items-center justify-center gap-[4px] rounded-[12px] bg-[#835FE8] px-[12px] py-[8px] text-[12px] font-bold text-[#FEFFFF] shadow-[0px_4px_2px_0px_rgba(146,154,165,0.05)] transition-opacity active:opacity-90"
              >
                <img
                  src="/figma/spark/icon-add-spot.svg"
                  alt=""
                  width={24}
                  height={24}
                  className="h-6 w-6 shrink-0"
                />
                <span className="truncate">Add Parking Spot</span>
              </button>
            )}
            {selected && (
              <button
                type="button"
                onClick={() => onRoute(selected)}
                className="flex h-[42px] min-w-0 items-center justify-center gap-[4px] rounded-[12px] bg-[#37BD6B] px-[12px] py-[8px] text-[12px] font-bold text-[#FEFFFF] shadow-[0px_4px_2px_0px_rgba(146,154,165,0.05)] transition-opacity active:opacity-90"
              >
                <img
                  src="/figma/spark/icon-route-here.svg"
                  alt=""
                  width={24}
                  height={24}
                  className="h-6 w-6 shrink-0"
                />
                <span className="truncate">Route Here</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
