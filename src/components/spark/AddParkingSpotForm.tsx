"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useContributor } from "@/hooks/useContributor";
import { useSkuterranAdmin } from "@/hooks/useSkuterranAdmin";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { getContributorStatus } from "@/lib/contributor";
import { getSkuterranAdminStatus } from "@/lib/admin";
import { uploadParkingPhotos } from "@/lib/parking-photos";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { ScooterParkingSpot } from "@/components/map/SparkParkingMap";

type Photo = { file: File; previewUrl: string };
type Coordinates = { lat: number; lon: number };
type ParkingDraft = {
  pickedLoc: Coordinates | null;
  nameInput?: string;
  addressInput: string;
  photos: string[];
  chargerAvailable: boolean;
  freeParking: boolean;
  hasCanopy?: boolean;
  locationType: "indoor" | "outdoor";
};

const PARKING_DRAFT_KEY = "skuterran_spark_add_draft_v1";
const IMAGE_FILE_EXTENSION = /\.(avif|bmp|gif|heic|heif|jpe?g|png|webp)$/i;

function isImageFile(file: File) {
  return !file.type || file.type.startsWith("image/") || IMAGE_FILE_EXTENSION.test(file.name);
}

async function compressParkingPhoto(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = async () => {
      URL.revokeObjectURL(objectUrl);
      try {
        for (const maxSide of [1080, 720, 480]) {
          const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Canvas unavailable");
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const encode = (quality: number) =>
            new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
          for (const quality of [0.82, 0.7, 0.55, 0.4, 0.35]) {
            const blob = await encode(quality);
            if (blob && blob.size <= 900 * 1024) {
              resolve(blob.type === "image/jpeg" ? blob : new Blob([blob], { type: "image/jpeg" }));
              return;
            }
          }
        }
        throw new Error("Could not compress photo");
      } catch (error) { reject(error); }
    };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error("Unsupported image format")); };
    image.src = objectUrl;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read photo"));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read photo"));
    reader.readAsDataURL(blob);
  });
}

async function reverseGeocodeAddress({ lat, lon }: Coordinates): Promise<string> {
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`, { headers: { Accept: "application/json" } });
    if (response.ok) {
      const result = await response.json() as { display_name?: string };
      if (result.display_name) return result.display_name;
    }
  } catch { /* Coordinates remain a valid address fallback. */ }
  return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
}

export function AddParkingSpotForm() {
  const router = useRouter();
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const contributor = useContributor();
  const { isAdmin, loading: adminLoading } = useSkuterranAdmin();
  // Keep the form mounted during the focus refresh that follows the native file dialog.
  // useContributor preserves the last known status while loading, so the file input and
  // the user's selected File objects survive the browser regaining focus.
  const canAddParking = (contributor.enabled || isAdmin) && Boolean(contributor.userId);
  const { showToast } = useToast();

  const [pickedLoc, setPickedLoc] = useState<Coordinates | null>(null);
  const [locationStatus, setLocationStatus] = useState<"idle" | "loading" | "granted" | "denied" | "unavailable">("idle");
  const [nameInput, setNameInput] = useState("");
  const [addressInput, setAddressInput] = useState("");
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [existingPhotos, setExistingPhotos] = useState<string[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(true);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState("");
  const [photoFeedbackError, setPhotoFeedbackError] = useState(false);
  const [chargerAvailable, setChargerAvailable] = useState(false);
  const [freeParking, setFreeParking] = useState(false);
  const [hasCanopy, setHasCanopy] = useState(false);
  const [locationType, setLocationType] = useState<"indoor" | "outdoor">("indoor");
  const [submitting, setSubmitting] = useState(false);
  const [accessGranted, setAccessGranted] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      let draft: ParkingDraft | null = null;
      try {
        const saved = sessionStorage.getItem(PARKING_DRAFT_KEY);
        if (saved) draft = JSON.parse(saved) as ParkingDraft;
        sessionStorage.removeItem(PARKING_DRAFT_KEY);
      } catch { /* Ignore an unavailable or invalid temporary form draft. */ }

      const params = new URLSearchParams(window.location.search);
      const requestedEditId = params.get("id");
      if (window.location.pathname.startsWith("/spark/edit") && !requestedEditId) {
        showToast(isEn ? "Parking spot not found." : "Parkiran tidak ditemukan.", "error");
        router.replace("/spark");
        setLoadingEdit(false);
        return;
      }
      if (window.location.pathname.startsWith("/spark/edit") && requestedEditId) {
        setEditId(requestedEditId);
        setLoadingEdit(true);
        try {
          const admin = await getSkuterranAdminStatus();
          if (!admin.isAdmin) throw new Error(isEn ? "Admin access is required to edit parking." : "Hanya admin yang dapat mengedit parkiran.");
          const { data, error } = await createClient().from("scooter_parking").select("*").eq("id", requestedEditId).single();
          if (error) throw error;
          if (cancelled) return;
          const spot = data as ScooterParkingSpot;
          setNameInput(spot.name ?? "");
          setAddressInput(spot.address ?? "");
          setPickedLoc({ lat: Number(spot.latitude), lon: Number(spot.longitude) });
          setLocationStatus("granted");
          setExistingPhotos(Array.isArray(spot.photos) ? spot.photos.filter((photo): photo is string => typeof photo === "string").slice(0, 3) : []);
          setChargerAvailable(Boolean(spot.charger_available));
          setFreeParking(Boolean(spot.free_parking));
          setHasCanopy(Boolean(spot.has_canopy));
          setLocationType(spot.location_type === "outdoor" ? "outdoor" : "indoor");
        } catch (error) {
          showToast(error instanceof Error ? error.message : (isEn ? "Could not load parking spot." : "Parkiran tidak dapat dimuat."), "error");
          router.replace("/spark");
        } finally {
          if (!cancelled) setLoadingEdit(false);
        }
        return;
      }
      setLoadingEdit(false);
      const lat = Number(params.get("lat"));
      const lon = Number(params.get("lon"));
      const routeLocation = Number.isFinite(lat) && Number.isFinite(lon) && params.has("lat") && params.has("lon")
        ? { lat, lon }
        : null;
      const initialLoc = routeLocation ?? draft?.pickedLoc ?? null;
      const routeAddress = params.get("address");
      setPickedLoc(initialLoc);
      setNameInput(draft?.nameInput ?? "");
      if (initialLoc) setLocationStatus("granted");
      if (routeAddress) setAddressInput(routeAddress);
      else if (draft?.addressInput) setAddressInput(draft.addressInput);
      setChargerAvailable(draft?.chargerAvailable ?? false);
      setFreeParking(draft?.freeParking ?? false);
      setHasCanopy(draft?.hasCanopy ?? false);
      setLocationType(draft?.locationType ?? "indoor");

      if (draft?.photos?.length) {
        const restored: Photo[] = [];
        for (const dataUrl of draft.photos.slice(0, 3)) {
          try {
            const blob = await (await fetch(dataUrl)).blob();
            const file = new File([blob], `parking-photo-${restored.length + 1}.jpg`, { type: blob.type || "image/jpeg" });
            restored.push({ file, previewUrl: URL.createObjectURL(file) });
          }
          catch { /* Keep the other photo previews if one draft image is damaged. */ }
        }
        if (!cancelled) setPhotos(restored);
      }

      const address = routeAddress || draft?.addressInput;
      if (initialLoc && !address) {
        setResolvingAddress(true);
        const resolved = await reverseGeocodeAddress(initialLoc);
        if (!cancelled) { setAddressInput(resolved); setResolvingAddress(false); }
        return;
      }
      if (initialLoc || address || cancelled) return;
      if (!navigator.geolocation) { setLocationStatus("unavailable"); return; }
      setLocationStatus("loading");
      navigator.geolocation.getCurrentPosition((position) => {
        if (cancelled) return;
        const loc = { lat: position.coords.latitude, lon: position.coords.longitude };
        setPickedLoc(loc);
        setLocationStatus("granted");
        setResolvingAddress(true);
        void reverseGeocodeAddress(loc).then((resolved) => {
          if (!cancelled) { setAddressInput(resolved); setResolvingAddress(false); }
        });
      }, () => { if (!cancelled) setLocationStatus("denied"); }, { enableHighAccuracy: true, timeout: 8000 });
    };
    void hydrate();
    return () => { cancelled = true; };
  }, [isEn, router, showToast]);

  useEffect(() => {
    if (loadingEdit) return;
    if (contributor.loading || adminLoading) return;
    const allowed = editId ? isAdmin : canAddParking;
    if (allowed) {
      setAccessGranted(true);
    } else {
      router.replace("/spark");
    }
  }, [adminLoading, canAddParking, contributor.loading, editId, isAdmin, loadingEdit, router]);

  const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    if (!files.length) {
      input.value = "";
      setPhotoFeedback(isEn ? "No photo selected." : "Belum ada foto dipilih.");
      setPhotoFeedbackError(false);
      return;
    }
    const remaining = 3 - existingPhotos.length - photos.length;
    if (remaining <= 0) {
      input.value = "";
      const msg = isEn ? "Maximum 3 photos allowed." : "Maksimal 3 foto.";
      setPhotoFeedback(msg);
      setPhotoFeedbackError(true);
      showToast(msg, "info");
      return;
    }
    const selected = files.slice(0, remaining).filter(isImageFile);
    if (!selected.length) {
      input.value = "";
      const msg = isEn ? "Choose an image file." : "Pilih file gambar.";
      setPhotoFeedback(msg);
      setPhotoFeedbackError(true);
      showToast(msg, "error");
      return;
    }
    const nextPhotos = selected.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    input.value = "";
    setPhotos((current) => [...current, ...nextPhotos].slice(0, 3));
    const total = Math.min(existingPhotos.length + photos.length + nextPhotos.length, 3);
    setPhotoFeedback(isEn ? `${total}/3 photos selected. Photos are compressed when you save.` : `${total}/3 foto dipilih. Foto dikompres saat disimpan.`);
    setPhotoFeedbackError(false);
  };

  useEffect(() => {
    const input = photoInputRef.current;
    if (!input) return;
    const onCancel = () => {
      setPhotoFeedback(isEn ? "Photo picker closed. No photo was selected." : "Pemilih foto ditutup. Belum ada foto dipilih.");
      setPhotoFeedbackError(false);
    };
    input.addEventListener("cancel", onCancel);
    return () => input.removeEventListener("cancel", onCancel);
  }, [isEn, accessGranted]);

  const requestCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatus("unavailable");
      return;
    }
    setLocationStatus("loading");
    navigator.geolocation.getCurrentPosition((position) => {
      const loc = { lat: position.coords.latitude, lon: position.coords.longitude };
      setPickedLoc(loc);
      setLocationStatus("granted");
      setResolvingAddress(true);
      void reverseGeocodeAddress(loc).then((address) => {
        setAddressInput(address);
        setResolvingAddress(false);
      });
    }, () => {
      setLocationStatus("denied");
      showToast(isEn ? "Allow location for this app, or choose the point on the map." : "Izinkan akses lokasi untuk aplikasi ini, atau pilih titik di peta.", "info");
    }, { enableHighAccuracy: true, timeout: 12000 });
  };

  const pickOnMap = async () => {
    try {
      const compressedDataUrls = await Promise.all(
        photos.map(async (photo) => blobToDataUrl(await compressParkingPhoto(photo.file)))
      );
      const draft: ParkingDraft = {
        pickedLoc,
        nameInput,
        addressInput,
        photos: compressedDataUrls,
        chargerAvailable,
        freeParking,
        hasCanopy,
        locationType,
      };
      sessionStorage.setItem(PARKING_DRAFT_KEY, JSON.stringify(draft));
      router.push("/spark?pickParking=1");
    } catch {
      showToast(isEn ? "Could not save this form before opening the map." : "Form belum bisa disimpan sebelum membuka peta.", "error");
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || compressingPhoto) return;
    if (!isSupabaseConfigured()) {
      showToast(isEn ? "Supabase API key required. Configure NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and NEXT_PUBLIC_SUPABASE_URL." : "API key Supabase diperlukan. Atur NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY dan NEXT_PUBLIC_SUPABASE_URL.", "error");
      return;
    }
    if (!canAddParking) {
      showToast(isEn ? "Enable Contributor in Settings to add parking." : "Aktifkan Contributor di Pengaturan untuk menambah parkiran.", "info");
      return;
    }
    if (!nameInput.trim() || !pickedLoc || !addressInput.trim() || existingPhotos.length + photos.length === 0) {
      showToast(isEn ? "Enter a location name and address, pick a map location, and add at least one photo." : "Isi nama dan alamat parkiran, pilih titik di peta, lalu tambahkan minimal satu foto.", "error");
      return;
    }

    setSubmitting(true);
    const uploadedPaths: string[] = [];
    let insertAttempted = false;
    try {
      const permission = await getContributorStatus();
      const admin = await getSkuterranAdminStatus();
      if (!permission.userId || (editId ? !admin.isAdmin : (!permission.enabled && !admin.isAdmin))) {
        void contributor.reload();
        throw new Error(editId
          ? (isEn ? "Only an admin can edit parking." : "Hanya admin yang dapat mengedit parkiran.")
          : (isEn ? "Only contributors can add parking. Enable Contributor in Settings." : "Hanya contributor yang bisa menambah parkiran. Aktifkan Contributor di Pengaturan."));
      }
      const supabase = createClient();
      let uploadedUrls: string[] = [];
      if (photos.length) {
        setCompressingPhoto(true);
        setPhotoFeedback(isEn ? "Compressing photos…" : "Mengompres foto…");
        setPhotoFeedbackError(false);
        const compressedPhotos = await Promise.all(photos.map((photo) => compressParkingPhoto(photo.file)));
        setPhotoFeedback(isEn ? "Uploading photos…" : "Mengunggah foto…");
        const uploaded = await uploadParkingPhotos(permission.userId, compressedPhotos);
        uploadedPaths.push(...uploaded.paths);
        uploadedUrls = uploaded.urls;
      }
      setPhotoFeedback(isEn ? "Saving parking spot…" : "Menyimpan lokasi parkir…");
      setPhotoFeedbackError(false);
      if (editId) {
        const { error } = await supabase.rpc("admin_update_parking_spot", {
          target_id: editId,
          spot_name: nameInput.trim(),
          spot_address: addressInput.trim(),
          spot_latitude: pickedLoc.lat,
          spot_longitude: pickedLoc.lon,
          spot_photos: [...existingPhotos, ...uploadedUrls],
          spot_charger_available: chargerAvailable,
          spot_free_parking: freeParking,
          spot_has_canopy: locationType === "outdoor" && hasCanopy,
          spot_location_type: locationType,
        });
        if (error) throw new Error(error.message);
      } else {
        const { data: profile } = await supabase.from("profiles").select("username").eq("id", permission.userId).maybeSingle();
        insertAttempted = true;
        const { data: inserted, error } = await supabase.from("scooter_parking").insert({
          user_id: permission.userId,
          username: profile?.username?.trim() || "Rider",
          name: nameInput.trim(),
          address: addressInput.trim(),
          latitude: pickedLoc.lat,
          longitude: pickedLoc.lon,
          photos: uploadedUrls,
          charger_available: chargerAvailable,
          free_parking: freeParking,
          has_canopy: locationType === "outdoor" && hasCanopy,
          location_type: locationType,
        }).select("*").single();
        if (error) throw new Error(error.message);
        void (inserted as ScooterParkingSpot | null);
      }
      showToast(editId
        ? (isEn ? "Parking spot updated." : "Parkiran berhasil diperbarui.")
        : admin.isAdmin
          ? (isEn ? "Scooter parking spot added!" : "Lokasi parkir skuter ditambahkan!")
          : (isEn ? "Submitted for approval. Your parking spot will appear after an admin reviews it." : "Dikirim untuk persetujuan. Lokasi parkir akan tampil setelah ditinjau admin."), "success");
      if (editId) window.dispatchEvent(new Event("spark-parking-updated"));
      router.replace("/spark");
    } catch (error) {
      if (!insertAttempted && uploadedPaths.length) await createClient().storage.from("parking-photos").remove(uploadedPaths).catch(() => {});
      const message = error instanceof Error ? error.message : "Gagal menyimpan parkiran.";
      setPhotoFeedback(message);
      setPhotoFeedbackError(true);
      const normalized = message.toLowerCase();
      if (normalized.includes("api key") || normalized.includes("apikey")) {
        showToast(isEn ? "Supabase API key is missing or invalid. Configure NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and redeploy." : "API key Supabase belum diatur atau tidak valid. Atur NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY lalu deploy ulang.", "error");
      } else if (normalized.includes("parking photo upload failed") && (normalized.includes("bucket") || normalized.includes("not found"))) {
        showToast(isEn ? "Parking photo storage is not configured. Apply migration 0012_spark_storage_repair.sql." : "Storage foto parkir belum dikonfigurasi. Terapkan migration 0012_spark_storage_repair.sql.", "error");
      } else if (normalized.includes("row-level security") || normalized.includes("permission denied")) {
        showToast(isEn ? "Photo upload was blocked. Confirm Contributor is enabled and apply the latest Spark storage migration." : "Upload foto ditolak. Pastikan Contributor aktif dan terapkan migration Spark terbaru.", "error");
      } else showToast(message, "error");
    } finally { setCompressingPhoto(false); setSubmitting(false); }
  };

  if (!accessGranted && (loadingEdit || contributor.loading || adminLoading || (editId ? !isAdmin : !canAddParking))) return <div className="min-h-dvh bg-[#F3F5F7]" />;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#F3F5F7]">
      <div className="page-gutter absolute inset-0 z-[800] overflow-y-auto bg-[#F3F5F7] pb-[calc(env(safe-area-inset-bottom)+116px)]">
        <form id="parking-spot-form" onSubmit={handleSubmit} className="mx-auto w-full max-w-[354px]">
          <header className="page-header-surface-fullbleed sticky top-0 z-30 -mx-[var(--page-gutter)] gap-[10px]">
            <button type="button" onClick={() => router.push("/spark")} aria-label={isEn ? "Back to Spark" : "Kembali ke Spark"} className="flex h-11 w-11 shrink-0 items-center justify-center">
              <img src="/figma/latest/00d0d0ec710ad4fb.svg" alt="" width="44" height="44" />
            </button>
            <h1 className="page-title min-w-0 flex-1 text-[#1C1C1E]">{editId ? (isEn ? "Edit Parking Spot" : "Edit Parkiran") : (isEn ? "Add Parking Spot" : "Tambah Parkiran")}</h1>
          </header>

          <div className="mt-6 space-y-6">
            <section className="space-y-3">
              <label htmlFor="parking-name" className="block text-xs leading-[normal] text-[#1C1C1E]/70">{isEn ? "Location Name *" : "Nama Lokasi *"}</label>
              <input
                id="parking-name"
                type="text"
                required
                maxLength={120}
                value={nameInput}
                onChange={(event) => setNameInput(event.target.value)}
                placeholder={isEn ? "e.g. Fatmawati Parking Spot" : "Contoh: Parkiran Fatmawati"}
                className={`h-12 w-full rounded-lg border border-[#E0E5E9] bg-transparent px-3 text-base leading-[normal] text-[#1C1C1E]/70 placeholder:text-[#1C1C1E]/70 focus:border-[#37BD6B] focus:outline-none ${nameInput.trim() ? "font-normal" : "font-bold"}`}
              />
            </section>
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs leading-[normal]">
                <label htmlFor="parking-address" className="flex-1 text-[#1C1C1E]/70">{isEn ? "Location Address *" : "Alamat Parkiran *"}</label>
                <button type="button" onClick={pickOnMap} className="shrink-0 font-bold text-[#37BD6B]">{isEn ? "Pick on Map" : "Pilih di Peta"}</button>
              </div>
              <textarea
                id="parking-address"
                rows={5}
                required
                value={addressInput}
                onChange={(event) => setAddressInput(event.target.value)}
                placeholder={resolvingAddress ? (isEn ? "Fetching address..." : "Mengambil alamat...") : (isEn ? "Parking address from map" : "Alamat parkiran dari peta")}
                className={`h-[147px] w-full resize-none rounded-lg border border-[#E0E5E9] bg-transparent p-3 text-base leading-[normal] text-[#1C1C1E]/70 placeholder:text-[#1C1C1E]/70 focus:border-[#37BD6B] focus:outline-none ${addressInput.trim() ? "font-normal" : "font-bold"}`}
              />
              {!pickedLoc && locationStatus !== "loading" && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-[#E0E5E9] bg-[#FAFAFA] px-3 py-2 text-xs text-[#1C1C1E]/70">
                  <span>{isEn ? "Allow location or choose a point on the map." : "Izinkan lokasi atau pilih titik di peta."}</span>
                  <button type="button" onClick={requestCurrentLocation} className="shrink-0 font-bold text-[#37BD6B]">
                    {locationStatus === "denied" ? (isEn ? "Retry" : "Coba lagi") : (isEn ? "Use GPS" : "Pakai GPS")}
                  </button>
                </div>
              )}
            </section>

            <section className="space-y-3">
              <p className="text-xs leading-[normal] text-[#1C1C1E]/70">{isEn ? "Location Photos *" : "Foto Lokasi *"}</p>
              <div className="flex items-center gap-3 overflow-x-auto">
                <div className="flex min-w-0 items-center gap-3">
                  <input
                    id="parking-photo-input"
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={compressingPhoto || submitting}
                    aria-label={isEn ? "Add parking photos" : "Tambah foto parkiran"}
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  {existingPhotos.length + photos.length < 3 && (
                    <button
                      type="button"
                      disabled={compressingPhoto || submitting}
                      onClick={() => photoInputRef.current?.click()}
                      className="flex h-[113px] w-[113px] shrink-0 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border-2 border-dashed border-[#E0E5E9] transition-colors hover:border-[#37BD6B] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <img src="/figma/latest/add-parking-icon-1.svg" alt="" width="24" height="24" />
                      <span className="text-xs font-bold leading-[normal] text-[#1C1C1E]/70">
                        {existingPhotos.length + photos.length === 0 ? (isEn ? "Required" : "Wajib") : (isEn ? "Add Photo" : "Tambah")}
                      </span>
                    </button>
                  )}
                  {existingPhotos.map((photoUrl, index) => (
                    <div key={`existing-${photoUrl}-${index}`} className="relative h-[113px] w-[113px] shrink-0 overflow-hidden rounded-xl">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photoUrl} alt={isEn ? `Parking photo ${index + 1}` : `Foto parkiran ${index + 1}`} className="h-full w-full object-cover" />
                      <button type="button" onClick={() => setExistingPhotos((current) => current.filter((_, photoIndex) => photoIndex !== index))} aria-label={isEn ? `Remove photo ${index + 1}` : `Hapus foto ${index + 1}`} className="absolute right-[6px] top-[6px] h-6 w-6">
                        <img src="/figma/latest/add-parking-icon-2.svg" alt="" width="24" height="24" />
                      </button>
                    </div>
                  ))}
                  {photos.map((photo, index) => (
                    <div key={`${photo.file.name}-${photo.file.lastModified}-${index}`} className="relative h-[113px] w-[113px] shrink-0 overflow-hidden rounded-xl">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo.previewUrl} alt={isEn ? `Parking photo ${index + 1}` : `Foto parkiran ${index + 1}`} className="h-full w-full object-cover" />
                      <button type="button" onClick={() => setPhotos((current) => current.filter((_, photoIndex) => photoIndex !== index))} aria-label={isEn ? `Remove photo ${index + 1}` : `Hapus foto ${index + 1}`} className="absolute right-[6px] top-[6px] h-6 w-6">
                        <img src="/figma/latest/add-parking-icon-2.svg" alt="" width="24" height="24" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              <p role="status" aria-live="polite" className={photoFeedbackError ? "text-xs text-[#F06464]" : "sr-only text-[#768190]"}>
                {compressingPhoto ? (isEn ? "Preparing selected photos…" : "Menyiapkan foto yang dipilih…") : photoFeedback || (isEn ? `${existingPhotos.length + photos.length}/3 photos selected` : `${existingPhotos.length + photos.length}/3 foto dipilih`)}
              </p>
            </section>

            <label className="flex h-8 cursor-pointer items-center justify-between gap-1 px-3 text-base font-bold leading-[normal] text-[#1C1C1E]/70">
              <span>{isEn ? "Charger Available" : "Charger Tersedia"}</span>
              <input type="checkbox" checked={chargerAvailable} onChange={(event) => setChargerAvailable(event.target.checked)} className="h-[18px] w-[18px] accent-[#37BD6B]" />
            </label>

            <label className="flex h-8 cursor-pointer items-center justify-between gap-1 px-3 text-base font-bold leading-[normal] text-[#1C1C1E]/70">
              <span>{isEn ? "Free Parking" : "Parkir Gratis"}</span>
              <input type="checkbox" checked={freeParking} onChange={(event) => setFreeParking(event.target.checked)} className="h-[18px] w-[18px] accent-[#37BD6B]" />
            </label>

            <div className="grid grid-cols-2 gap-3">
              {(["indoor", "outdoor"] as const).map((type) => (
                <button key={type} type="button" onClick={() => { setLocationType(type); if (type === "indoor") setHasCanopy(false); }} aria-pressed={locationType === type} className={`flex h-[42px] items-center justify-center rounded-lg px-6 text-base font-bold leading-[normal] transition-colors ${locationType === type ? "bg-[#37BD6B] text-white" : "border border-[#E0E5E9] text-[#1C1C1E]/70"}`}>
                  {type === "indoor" ? (isEn ? "Indoor" : "Dalam Ruangan") : (isEn ? "Outdoor" : "Luar Ruangan")}
                </button>
              ))}
            </div>
            {locationType === "outdoor" && (
              <label className="flex h-8 cursor-pointer items-center justify-between gap-1 px-3 text-base font-bold leading-[normal] text-[#1C1C1E]/70">
                <span>{isEn ? "Has a canopy?" : "Ada kanopi?"}</span>
                <input type="checkbox" checked={hasCanopy} onChange={(event) => setHasCanopy(event.target.checked)} className="h-[18px] w-[18px] accent-[#37BD6B]" />
              </label>
            )}
          </div>
        </form>
      </div>

      <div className="page-gutter pointer-events-none fixed inset-x-0 bottom-0 z-[850] mx-auto flex w-full max-w-[402px] justify-center bg-gradient-to-b from-[#F3F5F700] to-[#F3F5F7] to-[34.135%] pb-[calc(env(safe-area-inset-bottom)+32px)] pt-8">
        <button type="submit" form="parking-spot-form" disabled={submitting || compressingPhoto || (editId ? !isAdmin : !canAddParking) || existingPhotos.length + photos.length === 0 || !nameInput.trim() || !addressInput.trim() || !pickedLoc} className="pointer-events-auto flex h-[42px] w-full max-w-[354px] items-center justify-center gap-2 rounded-xl bg-[#37BD6B] px-6 text-base font-bold leading-[normal] text-white disabled:opacity-50">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{submitting ? (isEn ? "Uploading and saving…" : "Mengunggah dan menyimpan…") : editId ? (isEn ? "Save Changes" : "Simpan Perubahan") : (isEn ? "Save" : "Simpan")}</span>
        </button>
      </div>
    </div>
  );
}
