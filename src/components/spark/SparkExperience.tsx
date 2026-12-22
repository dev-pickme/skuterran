"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BatteryCharging,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useContributor } from "@/hooks/useContributor";
import { useSkuterranAdmin } from "@/hooks/useSkuterranAdmin";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { ConfirmDeleteDialog } from "@/components/ui/ConfirmDeleteDialog";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { searchDestination } from "@/lib/map-providers";
import type { NominatimPlace } from "@/types/database";
import type { ScooterParkingSpot } from "@/components/map/SparkParkingMap";

const SparkParkingMap = dynamic(
  () => import("@/components/map/SparkParkingMap"),
  {
    ssr: false,
    loading: () => (
      <div className="h-full w-full animate-pulse bg-[#0B0D10]" />
    ),
  }
);

async function reverseGeocodeAddress(
  lat: number,
  lon: number
): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`,
      { headers: { Accept: "application/json" } }
    );
    if (!res.ok) return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    const data = (await res.json()) as { display_name?: string };
    return data.display_name || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  } catch {
    return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  }
}

const PARKING_DRAFT_KEY = "skuterran_spark_add_draft_v1";

export function SparkExperience() {
  const router = useRouter();
  const { settings } = useUserSettings();
  const contributor = useContributor();
  const { isAdmin } = useSkuterranAdmin();
  const { showToast } = useToast();
  const canAddParking = (contributor.enabled || isAdmin) && Boolean(contributor.userId);
  const isEn = settings.language === "en";

  const [spots, setSpots] = useState<ScooterParkingSpot[]>([]);
  const [selectedSpot, setSelectedSpot] = useState<ScooterParkingSpot | null>(
    null
  );
  const [confirmDeleteSpot, setConfirmDeleteSpot] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [recenterActive, setRecenterActive] = useState(false);

  const [userPosition, setUserPosition] = useState<{
    lat: number;
    lon: number;
  } | null>(null);
  const [focusCoords, setFocusCoords] = useState<{
    lat: number;
    lon: number;
  } | null>(null);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimPlace[]>([]);
  const [searching, setSearching] = useState(false);

  // Add Spot state
  const [pickMode, setPickMode] = useState(false);

  const loadSpots = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("scooter_parking")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (data) {
      setSpots(data as ScooterParkingSpot[]);
    }
  }, []);

  useEffect(() => {
    void loadSpots();
  }, [loadSpots]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        };
        setUserPosition(coords);
        setFocusCoords(coords);
      },
      () => {},
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  // Debounced Nominatim search
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3) {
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
          userPosition ? { lat: userPosition.lat, lon: userPosition.lon } : null
        );
        if (!controller.signal.aborted) setSearchResults(res);
      } catch {
        if (!controller.signal.aborted) setSearchResults([]);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [searchQuery, userPosition]);

  const handleOpenSpot = useCallback((spot: ScooterParkingSpot) => {
    setSelectedSpot(spot);
    setSlideIdx(0);
    setFocusCoords({ lat: spot.latitude, lon: spot.longitude });
  }, []);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("pickParking") === "1") setPickMode(true);
  }, []);

  const handlePickMapPoint = useCallback(async (lat: number, lon: number) => {
    setPickMode(false);
    if (new URLSearchParams(window.location.search).get("pickParking") === "1") {
      const address = await reverseGeocodeAddress(lat, lon);
      router.push(`/spark/add?lat=${lat}&lon=${lon}&address=${encodeURIComponent(address)}`);
      return;
    }
    setFocusCoords({ lat, lon });
  }, [router]);

  const handleStartAddSpot = () => {
    if (canAddParking) router.push("/spark/add");
  };

  const handleDeleteSpot = async () => {
    if (!selectedSpot || !isAdmin) return;
    const spot = selectedSpot;
    const { error } = await createClient().from("scooter_parking").delete().eq("id", spot.id);
    if (error) { showToast(error.message, "error"); return; }
    setSpots((current) => current.filter((item) => item.id !== spot.id));
    setSelectedSpot(null);
    setConfirmDeleteSpot(false);
    const paths = spot.photos.map((url) => {
      const marker = "/storage/v1/object/public/parking-photos/";
      const index = url.indexOf(marker);
      return index >= 0 ? decodeURIComponent(url.slice(index + marker.length)) : null;
    }).filter((path): path is string => Boolean(path));
    if (paths.length) {
      const { error: photoError } = await createClient().storage.from("parking-photos").remove(paths);
      if (photoError) showToast(photoError.message, "error");
    }
    showToast(isEn ? "Parking spot deleted." : "Lokasi parkir dihapus.", "success");
  };

  return (
    <AppShell fullBleed hideNav>
      <div className="relative h-dvh w-full overflow-hidden bg-[#0B0D10]">
        <SparkParkingMap
          spots={spots}
          selectedSpotId={selectedSpot?.id ?? null}
          userPosition={userPosition}
          focusCoords={focusCoords}
          pickMode={pickMode}
          pickedLocation={null}
          onSelectSpot={handleOpenSpot}
          onPickLocation={(lat, lon) => void handlePickMapPoint(lat, lon)}
          onUserPan={() => setRecenterActive(false)}

        />

        {/* Top search bar */}
        <div className="page-search-gutter pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+44px)] z-[600]">
          <div className="pointer-events-auto mx-auto max-w-xl space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <img src="/figma/search.svg" alt="" width="24" height="24" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label={isEn ? "Search parking spot" : "Cari lokasi parkir"}
                  placeholder={isEn ? "Search Parking Spot" : "Cari lokasi parkir"}
                  className="h-[42px] w-full rounded-3xl border border-[#282E38] bg-[#14181E] pl-[42px] pr-9 text-xs text-[#FEFFFF] placeholder-[#FEFFFF]/70 focus:border-[#B6FF29] focus:outline-none"
                />
                {searching ? (
                  <Loader2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#B6FF29]" />
                ) : (
                  searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setSearchResults([]);
                      }}
                      aria-label={isEn ? "Clear search" : "Hapus pencarian"}
                      className="absolute right-0 top-1/2 flex h-11 w-9 -translate-y-1/2 items-center justify-center text-[#929AA5] hover:text-[#F5F7FA]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )
                )}
              </div>

            </div>

            {pickMode && (
              <div className="flex items-center justify-between rounded-xl border border-[#B6FF29] bg-[#15191F]/95 px-3.5 py-2.5 text-xs text-[#F5F7FA] shadow-lg">
                <span>
                  {isEn
                    ? "Tap on the map to set parking location"
                    : "Ketuk peta untuk menentukan lokasi parkir"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPickMode(false);
                    try { sessionStorage.removeItem(PARKING_DRAFT_KEY); } catch {}
                    router.replace("/spark");
                  }}
                  className="font-bold text-[#B6FF29]"
                >
                  {isEn ? "Cancel" : "Batal"}
                </button>
              </div>
            )}

            {searchResults.length > 0 && (
              <div className="max-h-56 overflow-y-auto rounded-xl border border-[#282E38] bg-[#15191F]/95 p-1.5 shadow-xl backdrop-blur-md">
                {searchResults.map((place) => (
                  <button
                    key={place.place_id}
                    type="button"
                    onClick={() => {
                      const lat = parseFloat(place.lat);
                      const lon = parseFloat(place.lon);
                      setFocusCoords({ lat, lon });
                      setSearchResults([]);
                    }}
                    className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#F5F7FA] hover:bg-[#1C222B]"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B6FF29]" />
                    <span className="line-clamp-2">{place.display_name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* One floating card: add parking by default, location details when selected. */}
        {!pickMode && (
          <div className="page-gutter pointer-events-none absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+32px)] z-[700]">
            <div className="pointer-events-auto relative mx-auto w-full max-w-lg">
              <Link href="/home" aria-label={isEn ? "Back to Home" : "Kembali ke Home"} className="absolute -top-[56px] left-0 flex h-11 w-11 items-center justify-center rounded-xl bg-[#14181E] text-[#929AA5]">
                <ArrowLeft className="h-6 w-6" />
              </Link>
              <button type="button" onClick={() => { if (userPosition) { setFocusCoords({ ...userPosition }); setRecenterActive(true); } }} disabled={!userPosition} aria-pressed={recenterActive} title={!userPosition ? (isEn ? "Waiting for GPS location" : "Menunggu lokasi GPS") : (isEn ? "Recenter map" : "Pusatkan lokasi")} aria-label={isEn ? "Recenter map" : "Pusatkan lokasi"} className={`absolute -top-[56px] right-0 flex h-11 w-11 items-center justify-center rounded-xl border shadow-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B6FF29] disabled:cursor-wait disabled:opacity-50 ${recenterActive ? "border-[#B6FF29]/50 bg-[#15191F] text-[#B6FF29]" : "border-[#282E38] bg-[#15191F]/95 text-[#FEFFFF] hover:bg-[#1C222B]"}`}>
                <img src={recenterActive ? "/figma/tracking-recenter-active.svg" : "/figma/tracking-recenter.svg"} alt="" width="24" height="24" />
              </button>
            </div>
            <section aria-label="Spark parking" className={`pointer-events-auto mx-auto max-h-[65dvh] w-full max-w-lg overflow-y-auto rounded-[18px] bg-[#14181E] p-4 shadow-xl space-y-4`}>
              {selectedSpot && <div className="flex items-center justify-end gap-2">
                {isAdmin && <button type="button" onClick={() => setConfirmDeleteSpot(true)} aria-label={isEn ? "Delete parking spot" : "Hapus lokasi parkir"} className="flex h-9 w-9 items-center justify-center rounded-xl text-[#FF6962] hover:bg-[#1C222B]"><Trash2 className="h-4 w-4" /></button>}
                {selectedSpot && (
                  <button type="button" onClick={() => setSelectedSpot(null)} aria-label="Close parking details"
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-[#929AA5] hover:bg-[#1C222B] hover:text-[#F5F7FA]">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>}
              {selectedSpot ? (
                <>
                  {/* Photo Slider (max 3 photos) */}
                  {selectedSpot.photos && selectedSpot.photos.length > 0 && (
                    <div className="relative overflow-hidden rounded-2xl border border-[#282E38] bg-[#0B0D10]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={selectedSpot.photos[slideIdx] || selectedSpot.photos[0]}
                        alt="Scooter parking"
                        className="h-[200px] w-full rounded-2xl object-cover"
                      />
                      {selectedSpot.photos.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setSlideIdx((prev) =>
                                prev === 0 ? selectedSpot.photos.length - 1 : prev - 1
                              )
                            }
                            className="absolute left-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"
                            aria-label="Previous photo"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSlideIdx((prev) =>
                                prev === selectedSpot.photos.length - 1 ? 0 : prev + 1
                              )
                            }
                            className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"
                            aria-label="Next photo"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                          <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1.5">
                            {selectedSpot.photos.map((_, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setSlideIdx(idx)}
                                className={`h-1.5 rounded-full transition-all ${
                                  idx === slideIdx
                                    ? "w-5 bg-[#B6FF29]"
                                    : "w-1.5 bg-white/50"
                                }`}
                                aria-label={`Photo ${idx + 1}`}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Address by maps */}
                  <div className="space-y-3 text-[#FEFFFF]">
                    <h2 className="text-lg leading-6 break-words font-bold">{selectedSpot.address.split(",")[0]} Parking Spot</h2>
                    <p className="text-sm leading-6 break-words text-[#FEFFFF]/70">{selectedSpot.address}</p>
                  </div>

                  {/* Badges */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedSpot.charger_available && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#B6FF29]/15 border border-[#B6FF29]/40 px-2.5 py-1 text-xs font-bold text-[#B6FF29]">
                        <BatteryCharging className="h-3.5 w-3.5" />
                        Charger Available
                      </span>
                    )}
                    {selectedSpot.free_parking && (
                      <span className="inline-flex items-center rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-1 text-xs font-bold text-emerald-400">
                        Free Parking
                      </span>
                    )}
                    <span className="inline-flex items-center rounded-lg border border-[#B6FF29] bg-[#B6FF29]/15 px-2.5 py-1 text-xs font-bold text-[#B6FF29]">
                      {selectedSpot.location_type === "indoor" ? "Indoor" : "Outdoor"}
                    </span>
                  </div>

                  {/* Uploader note */}
                  <p className="hidden text-xs text-[#929AA5]">
                    {isEn ? "Uploaded by " : "Diunggah oleh "}
                    <span className="font-semibold text-[#B6FF29]">
                      @{selectedSpot.username}
                    </span>
                  </p>
                </>
              ) : (
                <p className="text-center text-sm leading-5 text-[#FEFFFF]/70">
                <span className="text-xs">{isEn ? "Tap a scooter on the map to view parking details." : "Ketuk skuter di peta untuk melihat detail parkiran."}</span>
                </p>
              )}
              <button type="button" onClick={() => selectedSpot ? window.location.assign(`/tracking?destination=${encodeURIComponent(selectedSpot.address)}&lat=${selectedSpot.latitude}&lon=${selectedSpot.longitude}`) : void handleStartAddSpot()}
                disabled={!selectedSpot && !canAddParking}
                className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B6FF29] px-4 py-2 text-sm font-bold text-[#14181E] transition-colors hover:bg-[#B6FF29] disabled:cursor-not-allowed disabled:opacity-40 ${selectedSpot ? "" : ""}`}>
                {selectedSpot ? <><img src="/figma/tracking-start.svg" alt="" width="24" height="24" />{isEn ? "Route Here" : "Rute ke Sini"}</> : <><Plus className="h-6 w-6" />{isEn ? "Add Parking Spot" : "Tambah Lokasi Parkir"}</>}
              </button>
              {!selectedSpot && !canAddParking && (
                <p className="text-center text-xs text-[#929AA5]">
                  {!isSupabaseConfigured() ? (
                    isEn
                      ? "Supabase API key required. Configure NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and NEXT_PUBLIC_SUPABASE_URL."
                      : "API key Supabase diperlukan. Atur NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY dan NEXT_PUBLIC_SUPABASE_URL."
                  ) : contributor.loading ? (isEn ? "Checking contributor status..." : "Memeriksa status contributor...") : (
                    <Link href="/setting#contributor" className="font-semibold text-[#B6FF29] hover:underline">
                      {isEn ? "Enable Contributor in Settings to add parking" : "Aktifkan Contributor di Pengaturan untuk menambah parkiran"}
                    </Link>
                  )}
                </p>
              )}
            </section>
          </div>
        )}

      </div>
      <ConfirmDeleteDialog
        open={confirmDeleteSpot}
        title={isEn ? "Delete parking spot?" : "Hapus lokasi parkir?"}
        message={isEn ? "This parking spot and its photos will be deleted." : "Lokasi parkir beserta fotonya akan dihapus."}
        cancelLabel={isEn ? "Cancel" : "Batal"}
        confirmLabel={isEn ? "Delete" : "Hapus"}
        onCancel={() => setConfirmDeleteSpot(false)}
        onConfirm={() => void handleDeleteSpot()}
      />
    </AppShell>
  );
}
