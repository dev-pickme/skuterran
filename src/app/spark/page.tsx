"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  BatteryCharging,
  Camera,
  ChevronLeft,
  ChevronRight,
  CircleParking,
  Crosshair,
  Loader2,
  MapPin,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useContributor } from "@/hooks/useContributor";
import { getContributorStatus } from "@/lib/contributor";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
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

async function compressParkingPhoto(file: File): Promise<{
  blob: Blob;
  dataUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const maxSide = 1080;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");
        ctx.drawImage(img, 0, 0, width, height);

        const encode = (quality: number) =>
          new Promise<Blob | null>((res) =>
            canvas.toBlob((b) => res(b), "image/jpeg", quality)
          );

        for (const q of [0.82, 0.7, 0.55, 0.4]) {
          const blob = await encode(q);
          if (blob && blob.size <= 900 * 1024) {
            resolve({ blob, dataUrl: canvas.toDataURL("image/jpeg", q) });
            return;
          }
        }
        const fallbackBlob = await encode(0.35);
        if (!fallbackBlob) throw new Error("Failed to compress photo");
        resolve({
          blob: fallbackBlob,
          dataUrl: canvas.toDataURL("image/jpeg", 0.35),
        });
      } catch (error) {
        reject(error);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Unsupported image format"));
    };
    img.src = objectUrl;
  });
}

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

export default function SparkPage() {
  const { settings } = useUserSettings();
  const contributor = useContributor();
  const canAddParking = contributor.enabled && !contributor.loading && Boolean(contributor.userId);
  const { showToast } = useToast();
  const isEn = settings.language === "en";

  const [spots, setSpots] = useState<ScooterParkingSpot[]>([]);
  const [selectedSpot, setSelectedSpot] = useState<ScooterParkingSpot | null>(
    null
  );
  const [slideIdx, setSlideIdx] = useState(0);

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
  const [addMode, setAddMode] = useState(false);
  const [pickMode, setPickMode] = useState(false);
  const [pickedLoc, setPickedLoc] = useState<{
    lat: number;
    lon: number;
  } | null>(null);
  const [addressInput, setAddressInput] = useState("");
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const addressRequestRef = useRef(0);
  const [photos, setPhotos] = useState<{ blob: Blob; dataUrl: string }[]>([]);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [chargerAvailable, setChargerAvailable] = useState(false);
  const [freeParking, setFreeParking] = useState(true);
  const [locationType, setLocationType] = useState<"indoor" | "outdoor">(
    "outdoor"
  );
  const [submitting, setSubmitting] = useState(false);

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

  const handlePickMapPoint = useCallback(async (lat: number, lon: number) => {
    const request = ++addressRequestRef.current;
    setPickedLoc({ lat, lon });
    setPickMode(false);
    setAddMode(true);
    setResolvingAddress(true);
    const addr = await reverseGeocodeAddress(lat, lon);
    if (request === addressRequestRef.current) {
      setAddressInput(addr);
      setResolvingAddress(false);
    }
  }, []);

  useEffect(() => {
    if (!contributor.enabled) { setAddMode(false); setPickMode(false); }
  }, [contributor.enabled]);

  const handleStartAddSpot = async () => {
    if (!canAddParking) return;
    const request = ++addressRequestRef.current;
    setSelectedSpot(null);
    setPickedLoc(null);
    setAddressInput("");
    setResolvingAddress(false);
    setPhotos([]);
    setChargerAvailable(false);
    setFreeParking(true);
    setLocationType("outdoor");
    setAddMode(true);
    if (userPosition) {
      setPickedLoc(userPosition);
      setResolvingAddress(true);
      const addr = await reverseGeocodeAddress(
        userPosition.lat,
        userPosition.lon
      );
      if (request === addressRequestRef.current) {
        setAddressInput(addr);
        setResolvingAddress(false);
      }
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    const remaining = 3 - photos.length;
    if (remaining <= 0) {
      showToast(
        isEn ? "Maximum 3 photos allowed." : "Maksimal 3 foto.",
        "info"
      );
      return;
    }

    setCompressingPhoto(true);
    try {
      const toProcess = files.slice(0, remaining);
      const compressedList: { blob: Blob; dataUrl: string }[] = [];
      for (const f of toProcess) {
        if (!f.type.startsWith("image/")) continue;
        try {
          compressedList.push(await compressParkingPhoto(f));
        } catch {
          showToast(isEn ? `Could not process ${f.name}. Choose a JPEG, PNG, or WebP.` : `Gagal memproses ${f.name}. Pilih JPEG, PNG, atau WebP.`, "error");
        }
      }
      setPhotos((prev) => [...prev, ...compressedList].slice(0, 3));
    } catch {
      showToast(
        isEn ? "Failed to process image." : "Gagal memproses foto.",
        "error"
      );
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleSubmitSpot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured()) {
      showToast(
        isEn
          ? "Supabase API key required. Configure NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and NEXT_PUBLIC_SUPABASE_URL."
          : "API key Supabase diperlukan. Atur NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY dan NEXT_PUBLIC_SUPABASE_URL.",
        "error"
      );
      return;
    }
    if (!canAddParking) {
      showToast(isEn ? "Enable Contributor in Settings to add parking." : "Aktifkan Contributor di Pengaturan untuk menambah parkiran.", "info");
      return;
    }
    if (!pickedLoc) {
      showToast(
        isEn
          ? "Please select a parking location on the map."
          : "Pilih lokasi parkiran di peta.",
        "error"
      );
      return;
    }
    if (photos.length < 1) {
      showToast(
        isEn
          ? "At least 1 photo is required."
          : "Minimal 1 foto lokasi wajib diupload.",
        "error"
      );
      return;
    }
    if (!addressInput.trim()) {
      showToast(
        isEn ? "Address is required." : "Alamat parkiran wajib diisi.",
        "error"
      );
      return;
    }
    setSubmitting(true);
    const uploadedPaths: string[] = [];
    let insertAttempted = false;
    try {
      const supabase = createClient();
      // Recheck the server at submission; a stale open form cannot grant access.
      const permission = await getContributorStatus();
      if (!permission.userId || !permission.enabled) {
        void contributor.reload();
        throw new Error(isEn ? "Only contributors can add parking. Enable Contributor in Settings." : "Hanya contributor yang bisa menambah parkiran. Aktifkan Contributor di Pengaturan.");
      }
      const user = { id: permission.userId };

      const { data: prof } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .maybeSingle();

      const username =
        prof?.username?.trim() ||
        "Rider";

      const uploadedUrls: string[] = [];
      for (let i = 0; i < photos.length; i++) {
        const photo = photos[i];
        const path = `${user.id}/spark-${Date.now()}-${i}.jpg`;
        const { error: upErr } = await supabase.storage
          .from("parking-photos")
          .upload(path, photo.blob, {
            contentType: "image/jpeg",
            upsert: false,
          });
        if (!upErr) {
          uploadedPaths.push(path);
          const {
            data: { publicUrl },
          } = supabase.storage.from("parking-photos").getPublicUrl(path);
          uploadedUrls.push(publicUrl);
        } else {
          throw new Error(`Parking photo upload failed: ${upErr.message}`);
        }
      }

      insertAttempted = true;
      const { data: inserted, error } = await supabase
        .from("scooter_parking")
        .insert({
          user_id: user.id,
          username,
          address: addressInput.trim(),
          latitude: pickedLoc.lat,
          longitude: pickedLoc.lon,
          photos: uploadedUrls,
          charger_available: chargerAvailable,
          free_parking: freeParking,
          location_type: locationType,
        })
        .select("*")
        .single();

      if (error) throw new Error(error.message);

      if (inserted) {
        const newSpot = inserted as ScooterParkingSpot;
        setSpots((prev) => [newSpot, ...prev]);
        setSelectedSpot(newSpot);
        setSlideIdx(0);
      }

      setAddMode(false);
      setPhotos([]);
      setChargerAvailable(false);
      setFreeParking(true);
      setLocationType("outdoor");
      showToast(
        isEn
          ? "Scooter parking spot added!"
          : "Lokasi parkir skuter ditambahkan!",
        "success"
      );
    } catch (error) {
      if (!insertAttempted && uploadedPaths.length) {
        await createClient().storage.from("parking-photos").remove(uploadedPaths).catch(() => {});
      }
      const message = error instanceof Error ? error.message : "Gagal menyimpan parkiran.";
      const normalized = message.toLowerCase();
      if (normalized.includes("api key") || normalized.includes("apikey")) {
        showToast(isEn ? "Supabase API key is missing or invalid. Configure NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and redeploy." : "API key Supabase belum diatur atau tidak valid. Atur NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY lalu deploy ulang.", "error");
      } else if (normalized.includes("parking photo upload failed") && (normalized.includes("bucket") || normalized.includes("not found"))) {
        showToast(isEn ? "Parking photo storage is not configured. Apply migration 0012_spark_storage_repair.sql." : "Storage foto parkir belum dikonfigurasi. Terapkan migration 0012_spark_storage_repair.sql.", "error");
      } else if (normalized.includes("row-level security") || normalized.includes("permission denied")) {
        showToast(isEn ? "Photo upload was blocked. Confirm Contributor is enabled for this account and apply the latest Spark storage migration." : "Upload foto ditolak. Pastikan Contributor aktif untuk akun ini dan terapkan migration Spark terbaru.", "error");
      } else {
        showToast(message, "error");
      }
    } finally {
      setSubmitting(false);
    }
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
          pickedLocation={pickedLoc}
          onSelectSpot={handleOpenSpot}
          onPickLocation={(lat, lon) => void handlePickMapPoint(lat, lon)}
          onRecenter={() => {
            if (userPosition) {
              setFocusCoords({ ...userPosition });
            }
          }}
        />

        {/* Top search bar */}
        <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+44px)] z-[600] px-6">
          <div className="pointer-events-auto mx-auto max-w-xl space-y-2">
            <div className="flex items-center gap-2">
              <Link
                href="/home"
                aria-label={isEn ? "Back to Home" : "Kembali ke Home"}
                className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#14181E] text-[#929AA5] md:flex"
              >
                <ArrowLeft className="h-5 w-5" />
              </Link>

              <div className="relative flex-1 min-w-0">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-6 w-6 -translate-y-1/2 text-[#FEFFFF]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Parking Spot"
                  className="h-[42px] w-full rounded-3xl border border-[#282E38] bg-[#14181E] pl-[42px] pr-9 text-base text-[#FEFFFF] placeholder-[#FEFFFF]/70 focus:border-[#B6FF29] focus:outline-none"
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
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#929AA5] hover:text-[#F5F7FA]"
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
                    setAddMode(true);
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
        {!addMode && !pickMode && (
          <div className="pointer-events-none absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+32px)] z-[700] px-6">
            <div className="pointer-events-auto relative mx-auto w-full max-w-lg">
              <Link href="/home" aria-label={isEn ? "Back to Home" : "Kembali ke Home"} className="absolute -top-[56px] left-0 flex h-11 w-11 items-center justify-center rounded-xl bg-[#14181E] text-[#929AA5] md:hidden">
                <ArrowLeft className="h-6 w-6" />
              </Link>
              <button type="button" onClick={() => { if (userPosition) setFocusCoords({ ...userPosition }); }} aria-label="Recenter" className="absolute -top-[56px] right-0 flex h-11 w-11 items-center justify-center rounded-xl bg-[#14181E] text-[#929AA5] md:hidden"><Crosshair className="h-6 w-6" /></button>
            </div>
            <section aria-label="Spark parking" className={`pointer-events-auto mx-auto max-h-[65dvh] w-full max-w-lg overflow-y-auto rounded-[18px] bg-[#14181E] p-3 shadow-xl ${selectedSpot ? "space-y-4" : "space-y-[18px]"}`}>
              {selectedSpot && <div className="flex items-center justify-end gap-2">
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
                    <h2 className="text-2xl font-bold">{selectedSpot.address.split(",")[0]} Parking Spot</h2>
                    <p className="text-xl text-[#FEFFFF]/70">{selectedSpot.address}</p>
                  </div>

                  {/* Badges */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedSpot.charger_available && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#B6FF29]/15 border border-[#B6FF29]/40 px-2.5 py-1 text-[11px] font-bold text-[#B6FF29]">
                        <BatteryCharging className="h-3.5 w-3.5" />
                        Charger Available
                      </span>
                    )}
                    {selectedSpot.free_parking && (
                      <span className="inline-flex items-center rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-bold text-emerald-400">
                        Free Parking
                      </span>
                    )}
                    <span className="inline-flex items-center rounded-full border border-[#B6FF29] bg-[#B6FF29]/15 px-4 py-2 text-xl font-bold text-[#B6FF29]">
                      {selectedSpot.location_type === "indoor" ? "Indoor" : "Outdoor"}
                    </span>
                  </div>

                  {/* Uploader note */}
                  <p className="hidden text-[11px] text-[#929AA5]">
                    {isEn ? "Uploaded by " : "Diunggah oleh "}
                    <span className="font-semibold text-[#B6FF29]">
                      @{selectedSpot.username}
                    </span>
                  </p>
                </>
              ) : (
                <p className="text-center text-[10px] font-bold leading-[normal] text-[#FEFFFF]/70">
                  {isEn ? "Tap a scooter on the map to view parking details." : "Ketuk skuter di peta untuk melihat detail parkiran."}
                </p>
              )}
              <button type="button" onClick={() => selectedSpot ? window.location.assign(`/tracking?destination=${encodeURIComponent(selectedSpot.address)}&lat=${selectedSpot.latitude}&lon=${selectedSpot.longitude}`) : void handleStartAddSpot()}
                disabled={!selectedSpot && !canAddParking}
                className={`flex h-[42px] w-full items-center justify-center gap-1 rounded-xl bg-[#B6FF29] px-6 text-xs font-bold text-[#14181E] transition-colors hover:bg-[#B6FF29] disabled:cursor-not-allowed disabled:opacity-40 ${selectedSpot ? "" : ""}`}>
                {selectedSpot ? <><img src="/figma/tracking-start.svg" alt="" width="24" height="24" />Route Here</> : <><Plus className="h-6 w-6" />Add Parking Spot</>}
              </button>
              {!canAddParking && (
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

        {/* Add Parking Spot Modal */}
        {addMode && canAddParking && (
          <div className="fixed inset-0 z-[800] flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm">
            <form
              onSubmit={handleSubmitSpot}
              className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[#282E38] bg-[#15191F] p-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#F5F7FA]">
                  {isEn ? "Add Scooter Parking" : "Tambah Parkiran Skuter"}
                </h3>
                <button
                  type="button"
                  onClick={() => setAddMode(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-[#929AA5] hover:bg-[#1C222B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Pick Location */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#929AA5]">
                    {isEn ? "Location Address *" : "Alamat Parkiran *"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAddMode(false);
                      setPickMode(true);
                    }}
                    className="text-xs font-bold text-[#B6FF29]"
                  >
                    {isEn ? "Pick on Map" : "Pilih di Peta"}
                  </button>
                </div>
                <textarea
                  rows={2}
                  required
                  value={addressInput}
                  onChange={(e) => setAddressInput(e.target.value)}
                  placeholder={
                    resolvingAddress
                      ? isEn
                        ? "Fetching address..."
                        : "Mengambil alamat..."
                      : isEn
                        ? "Parking address from map"
                        : "Alamat parkiran dari peta"
                  }
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2 text-xs text-[#F5F7FA] focus:border-[#B6FF29] focus:outline-none"
                />
              </div>

              {/* Photos (1 required, up to 2 optional) */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-[#929AA5]">
                  {isEn
                    ? "Location Photos (1 required, max 3)"
                    : "Foto Lokasi (wajib 1, maks 3)"}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {photos.map((p, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-square overflow-hidden rounded-xl border border-[#282E38]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.dataUrl}
                        alt={`Photo ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPhotos((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-[#F06464]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {photos.length < 3 && (
                    <label className="relative flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#282E38] bg-[#0B0D10] text-[#929AA5] hover:border-[#B6FF29] hover:text-[#B6FF29]">
                      {compressingPhoto ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Camera className="h-5 w-5" />
                      )}
                      <span className="text-[10px] font-semibold">
                        {photos.length === 0
                          ? isEn
                            ? "Required"
                            : "Wajib"
                          : isEn
                            ? "Optional"
                            : "Opsional"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        disabled={compressingPhoto}
                        aria-label={isEn ? "Add parking photos" : "Tambah foto parkiran"}
                        onChange={handlePhotoUpload}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Badges / Options */}
              <div className="space-y-2">
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#282E38] bg-[#0B0D10] px-3.5 py-2.5 text-xs">
                  <span className="font-medium text-[#F5F7FA]">
                    Charger Available
                  </span>
                  <input
                    type="checkbox"
                    checked={chargerAvailable}
                    onChange={(e) => setChargerAvailable(e.target.checked)}
                    className="h-4 w-4 accent-[#B6FF29]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#282E38] bg-[#0B0D10] px-3.5 py-2.5 text-xs">
                  <span className="font-medium text-[#F5F7FA]">
                    Free Parking
                  </span>
                  <input
                    type="checkbox"
                    checked={freeParking}
                    onChange={(e) => setFreeParking(e.target.checked)}
                    className="h-4 w-4 accent-[#B6FF29]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  {(["indoor", "outdoor"] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setLocationType(type)}
                      className={`rounded-xl py-2.5 text-xs font-bold capitalize transition-colors ${
                        locationType === type
                          ? "bg-[#B6FF29] text-[#0B0D10]"
                          : "border border-[#282E38] bg-[#0B0D10] text-[#929AA5]"
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || compressingPhoto || !canAddParking}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#B6FF29] text-sm font-bold text-[#0B0D10] hover:bg-[#B6FF29] disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isEn ? "Save Parking Spot" : "Simpan Parkiran"}</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
