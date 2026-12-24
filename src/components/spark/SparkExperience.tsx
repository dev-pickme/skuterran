"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { useContributor } from "@/hooks/useContributor";
import { useSkuterranAdmin } from "@/hooks/useSkuterranAdmin";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { ConfirmDeleteDialog } from "@/components/ui/ConfirmDeleteDialog";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { haversineDistanceMeters } from "@/lib/geo";
import { SparkExplorerPanel } from "@/components/spark/SparkExplorerPanel";
import type { ScooterParkingSpot } from "@/components/map/SparkParkingMap";

const SparkParkingMap = dynamic(
  () => import("@/components/map/SparkParkingMap"),
  {
    ssr: false,
    loading: () => (
      <div className="h-full w-full animate-pulse bg-[#F3F5F7]" />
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
const PARKING_FILTERS = ["Indoor", "Charger", "Free"] as const;
type ParkingFilter = (typeof PARKING_FILTERS)[number];

export function SparkExperience() {
  const router = useRouter();
  const { settings } = useUserSettings();
  const contributor = useContributor();
  const { isAdmin } = useSkuterranAdmin();
  const { showToast } = useToast();
  const canAddParking = contributor.enabled && Boolean(contributor.userId);
  const isEn = settings.language === "en";

  const [spots, setSpots] = useState<ScooterParkingSpot[]>([]);
  const [spotsLoading, setSpotsLoading] = useState(true);
  const [filters, setFilters] = useState<ParkingFilter[]>([]);
  const filteredSpots = useMemo(() => spots.filter((spot) =>
    (!filters.includes("Charger") || spot.charger_available) &&
    (!filters.includes("Indoor") || spot.location_type === "indoor") &&
    (!filters.includes("Free") || spot.free_parking)
  ), [spots, filters]);
  const [selectedSpot, setSelectedSpot] = useState<ScooterParkingSpot | null>(
    null
  );
  const [confirmDeleteSpot, setConfirmDeleteSpot] = useState(false);
  const [editingSpot, setEditingSpot] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [addressDraft, setAddressDraft] = useState("");
  const [savingSpot, setSavingSpot] = useState(false);
  const [locationAttempt, setLocationAttempt] = useState(0);
  const [pickedLocation, setPickedLocation] = useState<{ lat: number; lon: number } | null>(null);

  const [userPosition, setUserPosition] = useState<{
    lat: number;
    lon: number;
  } | null>(null);
  const [focusCoords, setFocusCoords] = useState<{
    lat: number;
    lon: number;
  } | null>(null);
  const nearbySpots = useMemo(() => filteredSpots.map((spot) => ({
    spot,
    distance: userPosition ? haversineDistanceMeters(userPosition.lat, userPosition.lon, spot.latitude, spot.longitude) : null,
  })).sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0)), [filteredSpots, userPosition]);

  const [searchQuery, setSearchQuery] = useState("");

  // Add Spot state
  const [pickMode, setPickMode] = useState(false);

  const loadSpots = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const all: ScooterParkingSpot[] = [];
    const batchSize = 200;
    for (let offset = 0; ; offset += batchSize) {
      const { data, error } = await supabase.from("scooter_parking").select("*")
        .eq("approval_status", "approved")
        .order("created_at", { ascending: false }).order("id", { ascending: false })
        .range(offset, offset + batchSize - 1);
      if (error || !data) break;
      all.push(...(data as ScooterParkingSpot[]));
      if (data.length < batchSize) break;
    }
    setSpots(all);
    setSelectedSpot((current) => current ? all.find((spot) => spot.id === current.id) ?? current : current);
    if (all.length > 0) {
      setFocusCoords((current) => current ?? { lat: all[0].latitude, lon: all[0].longitude });
    }
  }, []);

  useEffect(() => {
    void loadSpots().catch(() => {}).finally(() => setSpotsLoading(false));
  }, [loadSpots]);

  useEffect(() => {
    const refreshParking = () => { void loadSpots(); };
    window.addEventListener("spark-parking-updated", refreshParking);
    return () => window.removeEventListener("spark-parking-updated", refreshParking);
  }, [loadSpots]);

  useEffect(() => {
    const unavailable = () => showToast(isEn ? "Location unavailable. Check location permissions and tap recenter to retry." : "Lokasi tidak tersedia. Periksa izin lokasi dan ketuk tombol pusatkan untuk mencoba lagi.", "error");
    if (!window.isSecureContext || !navigator.geolocation) {
      unavailable();
      return;
    }
    let firstFix = true;
    let reportedError = false;
    let watchId: number;
    const onPosition: PositionCallback = (pos) => {
      reportedError = false;
      const coords = {
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
      };
      setUserPosition(coords);
      if (firstFix) {
        firstFix = false;
        setFocusCoords(coords);
      }
    };
    watchId = navigator.geolocation.watchPosition(
      onPosition,
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          navigator.geolocation.clearWatch(watchId);
        }
        if (!reportedError) {
          reportedError = true;
          unavailable();
        }
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 15000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [locationAttempt, isEn, showToast]);

  const handleOpenSpot = useCallback((spot: ScooterParkingSpot) => {
    setSelectedSpot(spot);
    setEditingSpot(false);
    setFocusCoords({ lat: spot.latitude, lon: spot.longitude });
  }, []);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("pickParking") === "1") setPickMode(true);
  }, []);

  const handlePickMapPoint = useCallback(async (lat: number, lon: number) => {
    if (new URLSearchParams(window.location.search).get("pickParking") === "1") {
      setPickedLocation({ lat, lon });
      const address = await reverseGeocodeAddress(lat, lon);
      router.push(`/spark/add?lat=${lat}&lon=${lon}&address=${encodeURIComponent(address)}`);
      return;
    }
    setPickMode(false);
    setPickedLocation(null);
    setFocusCoords({ lat, lon });
  }, [router]);

  const handleStartAddSpot = () => {
    if (canAddParking) router.push("/spark/add");
  };

  const handleRecenter = () => {
    if (userPosition) setFocusCoords({ ...userPosition });
    else setLocationAttempt((attempt) => attempt + 1);
  };

  const canEditSpot = Boolean(selectedSpot && isAdmin);
  const handleSaveSpot = async () => {
    const name = nameDraft.trim();
    const address = addressDraft.trim();
    if (!selectedSpot || !canEditSpot || !name || !address || savingSpot) return;
    const id = selectedSpot.id;
    setSavingSpot(true);
    try {
      const { data, error } = await createClient().from("scooter_parking")
        .update({ name, address }).eq("id", id).select("name,address").single();
      if (error || !data) throw new Error(error?.message || "Unable to update parking location.");
      setSpots((current) => current.map((spot) => spot.id === id ? { ...spot, name: data.name, address: data.address } : spot));
      setSelectedSpot((current) => current?.id === id ? { ...current, name: data.name, address: data.address } : current);
      setEditingSpot(false);
      showToast(isEn ? "Parking location updated." : "Lokasi parkir berhasil diperbarui.", "success");
    } catch (error) {
      showToast(error instanceof Error ? error.message : (isEn ? "Unable to update parking location." : "Gagal memperbarui lokasi parkir."), "error");
    } finally {
      setSavingSpot(false);
    }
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
      <div className="relative h-dvh w-full overflow-hidden bg-[#F3F5F7]">
        <SparkParkingMap
          spots={filteredSpots}
          selectedSpotId={selectedSpot?.id ?? null}
          userPosition={userPosition}
          focusCoords={focusCoords}
          pickMode={pickMode}
          explorerStyle={!pickMode}
          pickedLocation={pickedLocation}
          onSelectSpot={handleOpenSpot}
          onPickLocation={(lat, lon) => void handlePickMapPoint(lat, lon)}
        />

        {pickMode && (
          <div className="page-search-gutter pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+24px)] z-[600]">
            <div className="pointer-events-auto flex min-h-11 items-center justify-between gap-3 rounded-xl border border-[#37BD6B] bg-white px-3.5 py-2.5 text-xs text-[#1C1C1E] shadow-lg">
              <span>{isEn ? "Tap the map to set the parking location." : "Ketuk peta untuk menentukan lokasi parkir."}</span>
              <button type="button" onClick={() => { setPickMode(false); setPickedLocation(null); try { sessionStorage.removeItem(PARKING_DRAFT_KEY); } catch {} router.replace("/spark"); }} className="shrink-0 font-bold text-[#37BD6B]">{isEn ? "Cancel" : "Batal"}</button>
            </div>
          </div>
        )}
        {pickMode && (
          <div className="pointer-events-none absolute inset-x-0 bottom-[max(16px,calc(env(safe-area-inset-bottom)+6px))] z-[700] flex justify-center">
            <div className="relative flex w-full max-w-[402px] items-center justify-between px-[24px]">
              <Link href="/home" aria-label={isEn ? "Back to Home" : "Kembali ke Home"} className="pointer-events-auto relative block h-[52px] w-[52px] shrink-0 transition-transform active:scale-95">
                <img src="/figma/spark/icon-back.svg" alt="" width={52} height={52} className="pointer-events-none h-[52px] w-[52px] max-w-none" />
              </Link>
              <button type="button" onClick={handleRecenter} aria-label={isEn ? "Recenter map" : "Pusatkan lokasi"} className="pointer-events-auto flex h-[44px] w-[44px] items-center justify-center rounded-[50px] bg-[#FEFFFF] shadow-[0px_4px_4px_0px_rgba(146,154,165,0.2)] transition-transform active:scale-95">
                <img src="/figma/spark/icon-recenter.svg" alt="" width={24} height={24} className="h-6 w-6" />
              </button>
            </div>
          </div>
        )}
        {!pickMode && <SparkExplorerPanel
          spots={nearbySpots.map(({ spot }) => spot)}
          selected={selectedSpot}
          query={searchQuery}
          onQuery={(value) => { setSearchQuery(value); setSelectedSpot(null); }}
          onSelect={handleOpenSpot}
          onRecenter={handleRecenter}
          onRoute={(spot) => router.push("/tracking?destination=" + encodeURIComponent(spot.address) + "&lat=" + spot.latitude + "&lon=" + spot.longitude)}
          canAddParking={canAddParking}
          onAddParking={handleStartAddSpot}
          canEditSelected={canEditSpot}
          isAdmin={isAdmin}
          onEditSelected={() => {
            if (!selectedSpot) return;
            router.push(`/spark/edit?id=${encodeURIComponent(selectedSpot.id)}`);
          }}
          onDeleteSelected={() => setConfirmDeleteSpot(true)}
          editingSelected={editingSpot}
          nameDraft={nameDraft}
          addressDraft={addressDraft}
          onNameDraft={setNameDraft}
          onAddressDraft={setAddressDraft}
          onSaveEdit={() => void handleSaveSpot()}
          onCancelEdit={() => setEditingSpot(false)}
          savingEdit={savingSpot}
          isEn={isEn}
          loading={spotsLoading}
          filters={filters}
          onToggleFilter={(filter) => {
            setFilters((current) => current.includes(filter as ParkingFilter)
              ? current.filter((item) => item !== filter)
              : [...current, filter as ParkingFilter]);
            setSelectedSpot(null);
          }}
        />}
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
