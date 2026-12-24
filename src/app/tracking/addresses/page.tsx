"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Check,
  Loader2,
  MapPin,
  MoreVertical,
  Navigation,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { useSavedLocations } from "@/hooks/useSavedLocations";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useTracking } from "@/components/tracking/TrackingProvider";
import { useToast } from "@/components/ui/Toast";
import { searchDestination } from "@/lib/map-providers";
import { formatDistance, haversineDistanceMeters } from "@/lib/geo";
import { LOCATION_ICONS, getLocationIcon } from "@/lib/location-icons";
import type { NominatimPlace } from "@/types/database";

export default function ChooseAddressPage() {
  const router = useRouter();
  const { settings } = useUserSettings();
  const { tracker, setMode, setPendingRouteTarget } = useTracking();
  const {
    locations,
    loading,
    saveLocation,
    updateLocation,
    removeLocation,
  } = useSavedLocations();
  const { showToast } = useToast();

  const isEn = settings.language === "en";
  const [fromSettingMap, setFromSettingMap] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setFromSettingMap(params.get("from") === "setting-map");
  }, []);

  // Add new state
  const [showAddForm, setShowAddForm] = useState(false);
  const [customLabel, setCustomLabel] = useState("");
  const [newIcon, setNewIcon] = useState("pin");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<NominatimPlace | null>(
    null
  );
  const [savingNew, setSavingNew] = useState(false);

  // Edit existing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingIcon, setEditingIcon] = useState("pin");
  const [editingAddressQuery, setEditingAddressQuery] = useState("");
  const [editingSearchResults, setEditingSearchResults] = useState<
    NominatimPlace[]
  >([]);
  const [editingSearching, setEditingSearching] = useState(false);
  const [editingSelectedPlace, setEditingSelectedPlace] =
    useState<NominatimPlace | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Live search for Add New form
  useEffect(() => {
    if (!showAddForm || selectedPlace) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchDestination(
          q,
          controller.signal,
          tracker.currentPosition
        );
        if (!controller.signal.aborted) {
          setSearchResults(res);
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, showAddForm, selectedPlace, tracker.currentPosition]);

  // Live search for Edit form address
  useEffect(() => {
    if (!editingId || editingSelectedPlace) return;
    const currentLoc = locations.find((l) => l.id === editingId);
    const q = editingAddressQuery.trim();
    if (q.length < 2 || (currentLoc && q === currentLoc.display_name)) {
      setEditingSearchResults([]);
      setEditingSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setEditingSearching(true);
      try {
        const res = await searchDestination(
          q,
          controller.signal,
          tracker.currentPosition
        );
        if (!controller.signal.aborted) {
          setEditingSearchResults(res);
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) {
          setEditingSearching(false);
        }
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    editingId,
    editingAddressQuery,
    editingSelectedPlace,
    locations,
    tracker.currentPosition,
  ]);

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlace) {
      showToast(
        isEn
          ? "Please select an address from the search results."
          : "Pilih alamat dari hasil pencarian terlebih dahulu.",
        "info"
      );
      return;
    }

    setSavingNew(true);
    try {
      const defaultName = selectedPlace.display_name.split(",")[0].trim();
      const name = customLabel.trim() || defaultName;
      const res = await saveLocation({
        name,
        display_name: selectedPlace.display_name,
        icon: newIcon,
        latitude: parseFloat(selectedPlace.lat),
        longitude: parseFloat(selectedPlace.lon),
      });

      if (res.alreadySaved) {
        showToast(
          isEn
            ? `"${name}" is already saved.`
            : `"${name}" sudah tersimpan.`,
          "info"
        );
      } else {
        showToast(
          isEn
            ? `Address "${name}" saved.`
            : `Alamat "${name}" berhasil disimpan.`,
          "success"
        );
      }

      setShowAddForm(false);
      setCustomLabel("");
      setNewIcon("pin");
      setSearchQuery("");
      setSearchResults([]);
      setSelectedPlace(null);
    } finally {
      setSavingNew(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editingName.trim()) {
      showToast(
        isEn ? "Name cannot be empty." : "Nama lokasi tidak boleh kosong.",
        "error"
      );
      return;
    }

    setSavingEdit(true);
    try {
      const ok = await updateLocation(id, {
        name: editingName.trim(),
        icon: editingIcon,
        ...(editingSelectedPlace
          ? {
              display_name: editingSelectedPlace.display_name,
              latitude: parseFloat(editingSelectedPlace.lat),
              longitude: parseFloat(editingSelectedPlace.lon),
            }
          : {}),
      });

      if (ok) {
        showToast(
          isEn ? "Address updated." : "Alamat berhasil diperbarui.",
          "success"
        );
        setEditingId(null);
        setEditingSelectedPlace(null);
        setEditingSearchResults([]);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          backHref={fromSettingMap ? "/setting/map" : "/tracking"}
          backLabel={
            fromSettingMap
              ? isEn
                ? "Back to Map Settings"
                : "Kembali ke Pengaturan Peta"
              : isEn
                ? "Back to Tracking"
                : "Kembali ke Pelacakan"
          }
          title={isEn ? "Choose an address" : "Pilih Alamat"}
          right={
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-semibold text-[#37BD6B] transition-colors hover:bg-[#37BD6B]/10"
            >
              {showAddForm ? (
                <span>{isEn ? "Cancel" : "Batal"}</span>
              ) : (
                <span>{isEn ? "Add new" : "Tambah baru"}</span>
              )}
            </button>
          }
        />

        {/* Add New Address Form */}
        {showAddForm && (
          <form
            onSubmit={handleSaveNew}
            className="rounded-2xl border border-[#37BD6B]/40 bg-[#FAFAFA] p-4 space-y-3"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#37BD6B]">
              {isEn ? "Add New Address" : "Tambah Alamat Baru"}
            </p>

            {/* Icon Selector */}
            <div className="space-y-1.5">
              <label className="text-xs text-[#768190]">
                {isEn ? "Icon" : "Ikon"}
              </label>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {LOCATION_ICONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = newIcon === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNewIcon(opt.id)}
                      title={isEn ? opt.labelEn : opt.labelId}
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        active
                          ? "border-[#37BD6B] bg-[#37BD6B] text-white"
                          : "border-[#E0E5E9] bg-[#F3F5F7] text-[#768190] hover:text-[#1C1C1E]"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#768190]">
                {isEn
                  ? "Label Name (Optional, e.g. Home, Office)"
                  : "Nama Label (Opsional, misal: Rumah, Kantor)"}
              </label>
              <input
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder={
                  isEn ? "Home / Office / Cafe" : "Rumah / Kantor / Kafe"
                }
                className="w-full rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] px-3.5 py-2.5 text-base text-sm text-[#1C1C1E] focus:border-[#37BD6B] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#768190]">
                {isEn ? "Search Address / Place" : "Cari Alamat / Lokasi"}
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#768190]" />
                <input
                  type="text"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSelectedPlace(null);
                    setSearchQuery(e.target.value);
                  }}
                  placeholder={
                    isEn
                      ? "Type address or place name..."
                      : "Ketik nama jalan atau lokasi..."
                  }
                className="w-full rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] py-2.5 pl-9 pr-9 text-xs font-normal text-[#1C1C1E] focus:border-[#37BD6B] focus:outline-none"
                />
                {searching && (
                  <Loader2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#37BD6B]" />
                )}
              </div>
            </div>

            {searchResults.length > 0 && !selectedPlace && (
              <div className="max-h-48 overflow-y-auto rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] p-1.5 space-y-1">
                {searchResults.map((place) => {
                  const pLat = parseFloat(place.lat);
                  const pLon = parseFloat(place.lon);
                  const distM = tracker.currentPosition
                    ? haversineDistanceMeters(
                        tracker.currentPosition.lat,
                        tracker.currentPosition.lon,
                        pLat,
                        pLon
                      )
                    : null;
                  const distFmt =
                    distM !== null
                      ? formatDistance(distM, settings.distance_unit)
                      : null;
                  return (
                    <button
                      key={place.place_id}
                      type="button"
                      onClick={() => {
                        setSelectedPlace(place);
                        setSearchQuery(place.display_name.split(",")[0].trim());
                      }}
                      className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#1C1C1E] hover:bg-[#E7EAEE]"
                    >
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#37BD6B]" />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2">{place.display_name}</p>
                        {distFmt && (
                          <p className="mt-0.5 text-xs font-semibold text-[#37BD6B]">
                            {distFmt.value} {distFmt.unitLabel}{" "}
                            {isEn ? "from your location" : "dari lokasi Anda"}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedPlace && (
              <div className="flex items-start gap-2 rounded-xl border border-[#37BD6B]/40 bg-[#37BD6B]/10 p-3 text-xs text-[#1C1C1E]">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#37BD6B]" />
                <span className="flex-1">{selectedPlace.display_name}</span>
                <button
                  type="button"
                  onClick={() => setSelectedPlace(null)}
                  className="text-[#768190] hover:text-[#1C1C1E]"
                  aria-label={isEn ? "Clear selection" : "Hapus pilihan"}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={!selectedPlace || savingNew}
              className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#37BD6B] py-2.5 text-xs font-bold text-white hover:bg-[#37BD6B] disabled:opacity-40"
            >
              {savingNew ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              <span>{isEn ? "Save Address" : "Simpan Alamat"}</span>
            </button>
          </form>
        )}

        {/* Saved Locations List */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Bookmark className="h-3.5 w-3.5 text-[#37BD6B]" />
            <h2 className="section-title text-[#768190]">
              {isEn ? "Saved Locations" : "Lokasi Tersimpan"} ({locations.length})
            </h2>
          </div>

          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]"
                />
              ))}
            </div>
          ) : locations.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E0E5E9] bg-[#FAFAFA]/60 p-8 text-center">
              <p className="text-sm font-medium text-[#1C1C1E]">
                {isEn ? "No saved addresses yet" : "Belum ada lokasi tersimpan"}
              </p>
              <p className="mt-1 text-xs text-[#768190]">
                {isEn
                  ? 'Tap "Add new" above to save a favorite destination.'
                  : 'Tekan "Tambah Baru" di atas untuk menyimpan alamat favorit.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {locations.map((loc) => {
                const isEditing = editingId === loc.id;
                const LocIcon = getLocationIcon(loc.icon);
                return (
                  <div
                    key={loc.id}
                    className="rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-4"
                  >
                    {isEditing ? (
                      <form
                        onSubmit={(e) => void handleSaveEdit(e, loc.id)}
                        className="space-y-3"
                      >
                        <div className="space-y-1.5">
                          <label className="text-xs text-[#768190]">
                            {isEn ? "Icon" : "Ikon"}
                          </label>
                          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                            {LOCATION_ICONS.map((opt) => {
                              const Icon = opt.icon;
                              const active = editingIcon === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setEditingIcon(opt.id)}
                                  title={isEn ? opt.labelEn : opt.labelId}
                                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                                    active
                                      ? "border-[#37BD6B] bg-[#37BD6B] text-white"
                                      : "border-[#E0E5E9] bg-[#F3F5F7] text-[#768190] hover:text-[#1C1C1E]"
                                  }`}
                                >
                                  <Icon className="h-4 w-4" />
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs text-[#768190]">
                            {isEn ? "Name" : "Nama"}
                          </label>
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            placeholder={isEn ? "Address name" : "Nama alamat"}
                            className="w-full rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] px-3 py-2 text-xs font-normal text-[#1C1C1E] focus:border-[#37BD6B] focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs text-[#768190]">
                            {isEn ? "Address" : "Alamat"}
                          </label>
                          <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#768190]" />
                            <input
                              type="text"
                              enterKeyHint="search"
                              value={editingAddressQuery}
                              onChange={(e) => {
                                setEditingSelectedPlace(null);
                                setEditingAddressQuery(e.target.value);
                              }}
                              placeholder={
                                isEn
                                  ? "Search new address..."
                                  : "Cari alamat baru..."
                              }
                              className="w-full rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] py-2 pl-9 pr-9 text-xs font-normal text-[#1C1C1E] focus:border-[#37BD6B] focus:outline-none"
                            />
                            {editingSearching && (
                              <Loader2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#37BD6B]" />
                            )}
                          </div>

                          {editingSearchResults.length > 0 &&
                            !editingSelectedPlace && (
                              <div className="max-h-40 overflow-y-auto rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] p-1.5 space-y-1">
                                {editingSearchResults.map((place) => (
                                  <button
                                    key={place.place_id}
                                    type="button"
                                    onClick={() => {
                                      setEditingSelectedPlace(place);
                                      setEditingAddressQuery(place.display_name);
                                    }}
                                    className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-[#1C1C1E] hover:bg-[#E7EAEE]"
                                  >
                                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#37BD6B]" />
                                    <span className="line-clamp-2">
                                      {place.display_name}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditingSelectedPlace(null);
                              setEditingSearchResults([]);
                            }}
                            className="flex min-h-[38px] items-center justify-center rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] text-xs font-semibold text-[#768190]"
                          >
                            {isEn ? "Cancel" : "Batal"}
                          </button>
                          <button
                            type="submit"
                            disabled={savingEdit}
                            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#37BD6B] text-xs font-bold text-white disabled:opacity-50"
                          >
                            {savingEdit ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            <span>{isEn ? "Save" : "Simpan"}</span>
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 flex-1 items-start gap-2.5">
                            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E7EAEE] text-[#37BD6B]">
                              <LocIcon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-bold text-[#1C1C1E]">
                                {loc.name}
                              </p>
                              <p className="line-clamp-2 text-xs text-[#768190]">
                                {loc.display_name}
                              </p>
                            </div>
                          </div>

                          {/* 3-Dot Menu (Edit & Delete) */}
                          <div className="relative shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuId((prev) =>
                                  prev === loc.id ? null : loc.id
                                )
                              }
                              aria-label={isEn ? "Options" : "Opsi"}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E0E5E9] bg-[#F3F5F7] text-[#768190] hover:border-[#37BD6B] hover:text-[#1C1C1E]"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>

                            {openMenuId === loc.id && (
                              <div className="absolute right-0 top-9 z-20 w-36 overflow-hidden rounded-xl border border-[#E0E5E9] bg-[#E7EAEE] py-1 shadow-xl">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setEditingId(loc.id);
                                    setEditingName(loc.name);
                                    setEditingIcon(loc.icon ?? "pin");
                                    setEditingAddressQuery(loc.display_name);
                                    setEditingSelectedPlace(null);
                                    setEditingSearchResults([]);
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#1C1C1E] hover:bg-[#E0E5E9]"
                                >
                                  <Pencil className="h-3.5 w-3.5 text-[#37BD6B]" />
                                  <span>{isEn ? "Edit" : "Ubah"}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setOpenMenuId(null);
                                    await removeLocation(loc.id);
                                    showToast(
                                      isEn
                                        ? `Address "${loc.name}" deleted.`
                                        : `Alamat "${loc.name}" dihapus.`,
                                      "info"
                                    );
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#F06464] hover:bg-[#E0E5E9]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>{isEn ? "Delete" : "Hapus"}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setMode("route");
                            setPendingRouteTarget({
                              lat: loc.latitude,
                              lon: loc.longitude,
                              name: loc.name,
                            });
                            router.push("/tracking");
                          }}
                          className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#37BD6B] bg-transparent py-2 text-xs font-bold text-[#37BD6B] transition-colors hover:bg-[#37BD6B]/10"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          <span>{isEn ? "Use" : "Gunakan"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
