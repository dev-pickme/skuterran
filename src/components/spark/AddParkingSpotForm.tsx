"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2 } from "lucide-react";
import { useContributor } from "@/hooks/useContributor";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { getContributorStatus } from "@/lib/contributor";
import { uploadParkingPhotos } from "@/lib/parking-photos";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { ScooterParkingSpot } from "@/components/map/SparkParkingMap";

type Photo = { blob: Blob; dataUrl: string };
type Coordinates = { lat: number; lon: number };
type ParkingDraft = {
  pickedLoc: Coordinates | null;
  addressInput: string;
  photos: string[];
  chargerAvailable: boolean;
  freeParking: boolean;
  locationType: "indoor" | "outdoor";
};

const PARKING_DRAFT_KEY = "skuterran_spark_add_draft_v1";

async function compressParkingPhoto(file: File): Promise<Photo> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = async () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const scale = Math.min(1, 1080 / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas unavailable");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const encode = (quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
        for (const quality of [0.82, 0.7, 0.55, 0.4, 0.35]) {
          const blob = await encode(quality);
          if (blob && blob.size <= 900 * 1024) {
            resolve({ blob, dataUrl: canvas.toDataURL("image/jpeg", quality) });
            return;
          }
        }
        throw new Error("Could not compress photo");
      } catch (error) { reject(error); }
    };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error("Unsupported image format")); };
    image.src = objectUrl;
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
  const canAddParking = contributor.enabled && !contributor.loading && Boolean(contributor.userId);
  const { showToast } = useToast();

  const [pickedLoc, setPickedLoc] = useState<Coordinates | null>(null);
  const [locationStatus, setLocationStatus] = useState<"idle" | "loading" | "granted" | "denied" | "unavailable">("idle");
  const [addressInput, setAddressInput] = useState("");
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState("");
  const [photoFeedbackError, setPhotoFeedbackError] = useState(false);
  const [chargerAvailable, setChargerAvailable] = useState(false);
  const [freeParking, setFreeParking] = useState(false);
  const [locationType, setLocationType] = useState<"indoor" | "outdoor">("indoor");
  const [submitting, setSubmitting] = useState(false);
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
      const lat = Number(params.get("lat"));
      const lon = Number(params.get("lon"));
      const routeLocation = Number.isFinite(lat) && Number.isFinite(lon) && params.has("lat") && params.has("lon")
        ? { lat, lon }
        : null;
      const initialLoc = routeLocation ?? draft?.pickedLoc ?? null;
      const routeAddress = params.get("address");
      setPickedLoc(initialLoc);
      if (initialLoc) setLocationStatus("granted");
      if (routeAddress) setAddressInput(routeAddress);
      else if (draft?.addressInput) setAddressInput(draft.addressInput);
      setChargerAvailable(draft?.chargerAvailable ?? false);
      setFreeParking(draft?.freeParking ?? false);
      setLocationType(draft?.locationType ?? "indoor");

      if (draft?.photos?.length) {
        const restored: Photo[] = [];
        for (const dataUrl of draft.photos.slice(0, 3)) {
          try { restored.push({ dataUrl, blob: await (await fetch(dataUrl)).blob() }); }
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
  }, []);

  useEffect(() => {
    if (contributor.loading) return;
    if (!contributor.enabled || !contributor.userId) router.replace("/spark");
  }, [contributor.enabled, contributor.loading, contributor.userId, router]);

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) {
      setPhotoFeedback(isEn ? "No photo selected." : "Belum ada foto dipilih.");
      setPhotoFeedbackError(false);
      return;
    }
    const remaining = 3 - photos.length;
    if (remaining <= 0) {
      setPhotoFeedback(isEn ? "Maximum 3 photos allowed." : "Maksimal 3 foto.");
      setPhotoFeedbackError(true);
      return;
    }
    setCompressingPhoto(true);
    setPhotoFeedback(isEn ? "Preparing photo…" : "Menyiapkan foto…");
    setPhotoFeedbackError(false);
    try {
      const processed: Photo[] = [];
      let processingError = false;
      for (const file of files.slice(0, remaining)) {
        if (!file.type.startsWith("image/")) {
          setPhotoFeedback(isEn ? "Choose a JPEG, PNG, or WebP image." : "Pilih foto JPEG, PNG, atau WebP.");
          setPhotoFeedbackError(true);
          processingError = true;
          continue;
        }
        try { processed.push(await compressParkingPhoto(file)); }
        catch { setPhotoFeedback(isEn ? `Could not process ${file.name}. Choose a JPEG, PNG, or WebP.` : `Gagal memproses ${file.name}. Pilih JPEG, PNG, atau WebP.`); setPhotoFeedbackError(true); processingError = true; }
      }
      if (processed.length) {
        setPhotos((current) => [...current, ...processed].slice(0, 3));
        const total = Math.min(photos.length + processed.length, 3);
        setPhotoFeedback(isEn ? `${processed.length} photo${processed.length === 1 ? "" : "s"} added. ${total}/3 selected.` : `${processed.length} foto ditambahkan. ${total}/3 dipilih.`);
        setPhotoFeedbackError(false);
      } else if (!processingError) {
        setPhotoFeedback(isEn ? "No supported photos were added." : "Tidak ada foto yang berhasil ditambahkan.");
        setPhotoFeedbackError(true);
      }
    } catch {
      setPhotoFeedback(isEn ? "Failed to process image. Try another photo." : "Gagal memproses foto. Coba foto lain.");
      setPhotoFeedbackError(true);
    } finally { setCompressingPhoto(false); }
  };

  const handlePhotoPickerCancel = () => {
    setPhotoFeedback(isEn ? "Photo picker closed. No photo was selected." : "Pemilih foto ditutup. Belum ada foto dipilih.");
    setPhotoFeedbackError(false);
  };

  useEffect(() => {
    const input = photoInputRef.current;
    input?.addEventListener("cancel", handlePhotoPickerCancel);
    return () => input?.removeEventListener("cancel", handlePhotoPickerCancel);
  }, [isEn]);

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

  const pickOnMap = () => {
    try {
      const draft: ParkingDraft = {
        pickedLoc,
        addressInput,
        photos: photos.map((photo) => photo.dataUrl),
        chargerAvailable,
        freeParking,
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
    if (!pickedLoc || !addressInput.trim() || photos.length === 0) {
      showToast(isEn ? "Add a location, address, and at least one photo." : "Isi lokasi dan alamat, lalu tambahkan minimal satu foto.", "error");
      return;
    }

    setSubmitting(true);
    const uploadedPaths: string[] = [];
    let insertAttempted = false;
    try {
      const permission = await getContributorStatus();
      if (!permission.userId || !permission.enabled) {
        void contributor.reload();
        throw new Error(isEn ? "Only contributors can add parking. Enable Contributor in Settings." : "Hanya contributor yang bisa menambah parkiran. Aktifkan Contributor di Pengaturan.");
      }
      const supabase = createClient();
      const { data: profile } = await supabase.from("profiles").select("username").eq("id", permission.userId).maybeSingle();
      setPhotoFeedback(isEn ? "Uploading photos…" : "Mengunggah foto…");
      const uploaded = await uploadParkingPhotos(permission.userId, photos.map((photo) => photo.blob));
      uploadedPaths.push(...uploaded.paths);
      setPhotoFeedback(isEn ? "Photos uploaded. Saving parking spot…" : "Foto terunggah. Menyimpan lokasi parkir…");
      setPhotoFeedbackError(false);
      insertAttempted = true;
      const { data: inserted, error } = await supabase.from("scooter_parking").insert({
        user_id: permission.userId,
        username: profile?.username?.trim() || "Rider",
        address: addressInput.trim(),
        latitude: pickedLoc.lat,
        longitude: pickedLoc.lon,
        photos: uploaded.urls,
        charger_available: chargerAvailable,
        free_parking: freeParking,
        location_type: locationType,
      }).select("*").single();
      if (error) throw new Error(error.message);
      void (inserted as ScooterParkingSpot | null);
      showToast(isEn ? "Scooter parking spot added!" : "Lokasi parkir skuter ditambahkan!", "success");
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
    } finally { setSubmitting(false); }
  };

  if (!canAddParking) return <div className="min-h-dvh bg-[#0B0D10]" />;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0B0D10]">
      <div className="absolute inset-0 z-[800] overflow-y-auto bg-[#0B0D10] px-6 pb-[calc(env(safe-area-inset-bottom)+116px)] pt-[calc(env(safe-area-inset-top)+44px)]">
        <form id="parking-spot-form" onSubmit={handleSubmit} className="mx-auto w-full max-w-[354px]">
          <header className="flex h-[50px] items-center gap-[10px]">
            <button type="button" onClick={() => router.push("/spark")} aria-label={isEn ? "Back to Spark" : "Kembali ke Spark"} className="flex h-11 w-11 shrink-0 items-center justify-center">
              <img src="/figma/latest/00d0d0ec710ad4fb.svg" alt="" width="44" height="44" />
            </button>
            <h1 className="min-w-0 flex-1 text-[19px] font-bold leading-normal text-[#FEFFFF]">{isEn ? "Add Parking Spot" : "Tambah Parkiran"}</h1>
          </header>

          <div className="mt-8 space-y-6">
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs leading-[normal]">
                <label htmlFor="parking-address" className="flex-1 text-[#FEFFFF]/70">{isEn ? "Location Address *" : "Alamat Parkiran *"}</label>
                <button type="button" onClick={pickOnMap} className="shrink-0 font-bold text-[#B6FF29]">{isEn ? "Pick on Map" : "Pilih di Peta"}</button>
              </div>
              <textarea
                id="parking-address"
                rows={5}
                required
                value={addressInput}
                onChange={(event) => setAddressInput(event.target.value)}
                placeholder={resolvingAddress ? (isEn ? "Fetching address..." : "Mengambil alamat...") : (isEn ? "Parking address from map" : "Alamat parkiran dari peta")}
                className={`h-[147px] w-full resize-none rounded-lg border border-[#282E38] bg-transparent p-3 text-base leading-[normal] text-[#FEFFFF]/70 placeholder:text-[#FEFFFF]/70 focus:border-[#B6FF29] focus:outline-none ${addressInput.trim() ? "font-normal" : "font-bold"}`}
              />
              {(locationStatus === "denied" || locationStatus === "unavailable") && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-[#282E38] bg-[#14181E] px-3 py-2 text-xs text-[#FEFFFF]/70">
                  <span>{isEn ? "Allow location or choose a point on the map." : "Izinkan lokasi atau pilih titik di peta."}</span>
                  {locationStatus === "denied" && (
                    <button type="button" onClick={requestCurrentLocation} className="shrink-0 font-bold text-[#B6FF29]">
                      {isEn ? "Retry" : "Coba lagi"}
                    </button>
                  )}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <p className="text-xs leading-[normal] text-[#FEFFFF]/70">{isEn ? "Location Photos *" : "Foto Lokasi *"}</p>
              <div className="flex items-center gap-3 overflow-x-auto">
                <div className={`relative flex h-[113px] w-[113px] shrink-0 items-center justify-center overflow-hidden rounded-xl text-[#929AA5] ${compressingPhoto || submitting || photos.length >= 3 ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${isEn ? "" : "border-2 border-dashed border-[#282E38]"}`}>
                  {isEn ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src="/figma/latest/parking-upload-placeholder.png" alt="" width="113" height="113" className="absolute inset-0 h-full w-full rounded-xl object-cover" />
                  ) : (
                    <span className="flex flex-col items-center gap-1.5">
                      {compressingPhoto ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
                      <span className="text-xs font-bold text-[#FEFFFF]/70">Wajib</span>
                    </span>
                  )}
                  <input id="parking-photo-input" ref={photoInputRef} type="file" accept="image/*" multiple disabled={compressingPhoto || submitting || photos.length >= 3} aria-label={isEn ? "Add parking photos" : "Tambah foto parkiran"} onChange={handlePhotoUpload} className="sr-only" />
                  <button type="button" disabled={compressingPhoto || submitting || photos.length >= 3} aria-label={isEn ? "Choose parking photos" : "Pilih foto parkiran"} onClick={() => {
                    // Open the native picker directly from the user's gesture before updating React state.
                    photoInputRef.current?.click();
                    setPhotoFeedback(isEn ? "Opening photo picker…" : "Membuka galeri foto…");
                    setPhotoFeedbackError(false);
                  }} className="absolute inset-0 z-10 cursor-pointer disabled:cursor-not-allowed" />
                </div>

                {photos.map((photo, index) => (
                  <div key={`${index}-${photo.dataUrl.slice(-24)}`} className="relative h-[113px] w-[113px] shrink-0 overflow-hidden rounded-xl">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.dataUrl} alt={isEn ? `Parking photo ${index + 1}` : `Foto parkiran ${index + 1}`} className="h-full w-full object-cover" />
                    <button type="button" onClick={() => setPhotos((current) => current.filter((_, photoIndex) => photoIndex !== index))} aria-label={isEn ? `Remove photo ${index + 1}` : `Hapus foto ${index + 1}`} className="absolute right-[6px] top-[6px] h-6 w-6">
                      <img src="/figma/latest/add-parking-icon-2.svg" alt="" width="24" height="24" />
                    </button>
                  </div>
                ))}
              </div>
              <p role="status" aria-live="polite" className={`min-h-4 text-xs ${photoFeedbackError ? "text-[#F06464]" : "text-[#929AA5]"}`}>
                {compressingPhoto ? (isEn ? "Preparing selected photos…" : "Menyiapkan foto yang dipilih…") : photoFeedback || (isEn ? `${photos.length}/3 photos selected` : `${photos.length}/3 foto dipilih`)}
              </p>
            </section>

            <label className="flex h-8 cursor-pointer items-center justify-between gap-1 px-3 text-base font-bold leading-[normal] text-[#FEFFFF]/70">
              <span>{isEn ? "Charger Available" : "Charger Tersedia"}</span>
              <input type="checkbox" checked={chargerAvailable} onChange={(event) => setChargerAvailable(event.target.checked)} className="h-[18px] w-[18px] accent-[#B6FF29]" />
            </label>

            <label className="flex h-8 cursor-pointer items-center justify-between gap-1 px-3 text-base font-bold leading-[normal] text-[#FEFFFF]/70">
              <span>{isEn ? "Free Parking" : "Parkir Gratis"}</span>
              <input type="checkbox" checked={freeParking} onChange={(event) => setFreeParking(event.target.checked)} className="h-[18px] w-[18px] accent-[#B6FF29]" />
            </label>

            <div className="grid grid-cols-2 gap-3">
              {(["indoor", "outdoor"] as const).map((type) => (
                <button key={type} type="button" onClick={() => setLocationType(type)} aria-pressed={locationType === type} className={`flex h-[42px] items-center justify-center rounded-lg px-6 text-base font-bold leading-[normal] transition-colors ${locationType === type ? "bg-[#B6FF29] text-[#14181E]" : "border border-[#282E38] text-[#FEFFFF]/70"}`}>
                  {type === "indoor" ? (isEn ? "Indoor" : "Dalam Ruangan") : (isEn ? "Outdoor" : "Luar Ruangan")}
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[850] mx-auto flex w-full max-w-[402px] justify-center bg-gradient-to-b from-[#0B0D1000] to-[#0B0D10] to-[34.135%] px-6 pb-[calc(env(safe-area-inset-bottom)+32px)] pt-8">
        <button type="submit" form="parking-spot-form" disabled={submitting || compressingPhoto || !canAddParking || photos.length === 0 || !addressInput.trim() || !pickedLoc} className="pointer-events-auto flex h-[42px] w-full max-w-[354px] items-center justify-center gap-2 rounded-xl bg-[#B6FF29] px-6 text-base font-bold leading-[normal] text-[#14181E] disabled:opacity-50">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{submitting ? (isEn ? "Uploading and saving…" : "Mengunggah dan menyimpan…") : (isEn ? "Save" : "Simpan")}</span>
        </button>
      </div>
    </div>
  );
}
