"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bike, ImagePlus, Loader2, Save, Trash2 } from "lucide-react";
import { ELECTRIC_SCOOTERS, SCOOTER_CATEGORIES, type ElectricScooter } from "@/data/scooters";
import { useSkuterranAdmin } from "@/hooks/useSkuterranAdmin";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { mapScooterRow, scooterIdFromNames, scooterPhotoPathFromUrl } from "@/lib/scooter-catalog";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png"]);

export function ScooterForm({ scooterId }: { scooterId?: string }) {
  const router = useRouter();
  const { isAdmin, loading: adminLoading } = useSkuterranAdmin();
  const { settings } = useUserSettings();
  const { showToast } = useToast();
  const isEn = settings.language === "en";
  const isEditing = Boolean(scooterId);
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [category, setCategory] = useState<ElectricScooter["category"]>("Commuter");
  const [maxSpeed, setMaxSpeed] = useState("25");
  const [rangeKm, setRangeKm] = useState("30");
  const [motorPower, setMotorPower] = useState("");
  const [battery, setBattery] = useState("");
  const [weightKg, setWeightKg] = useState("15");
  const [tire, setTire] = useState("");
  const [currentImageUrl, setCurrentImageUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isEditing || !scooterId || !isAdmin || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const { data, error } = await createClient().from("scooters").select("*").eq("id", scooterId).maybeSingle();
        if (!active) return;
        if (error || !data) {
          showToast(error?.message || (isEn ? "Scooter not found." : "Skuter tidak ditemukan."), "error");
          router.replace("/scolist");
        } else {
          const scooter = mapScooterRow(data as Record<string, unknown>);
          setBrand(scooter.brand);
          setModel(scooter.model);
          setCategory(scooter.category);
          setMaxSpeed(String(scooter.maxSpeedKmh));
          setRangeKm(String(scooter.rangeKm));
          setMotorPower(scooter.motorPower === "-" ? "" : scooter.motorPower);
          setBattery(scooter.battery === "-" ? "" : scooter.battery);
          setWeightKg(String(scooter.weightKg));
          setTire(scooter.tire === "-" ? "" : scooter.tire);
          setCurrentImageUrl(scooter.imageUrl ?? null);
        }
        setLoading(false);
      } catch (error) {
        if (!active) return;
        setLoading(false);
        showToast(error instanceof Error ? error.message : "Could not load scooter.", "error");
      }
    })();
    return () => { active = false; };
  }, [isAdmin, isEditing, isEn, router, scooterId, showToast]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const imageUrl = useMemo(() => {
    if (removePhoto) return null;
    return previewUrl || currentImageUrl;
  }, [currentImageUrl, previewUrl, removePhoto]);

  const choosePhoto = (file: File | null) => {
    if (!file) return;
    if (!PHOTO_TYPES.has(file.type)) {
      showToast(isEn ? "Choose a JPG or PNG image." : "Pilih gambar JPG atau PNG.", "error");
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      showToast(isEn ? "Scooter photo must be 5 MB or smaller." : "Foto skuter maksimal 5 MB.", "error");
      return;
    }
    setSelectedFile(file);
    setRemovePhoto(false);
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isAdmin || !isSupabaseConfigured()) {
      showToast(isEn ? "Admin access is required." : "Akses admin diperlukan.", "error");
      return;
    }
    const speed = Number(maxSpeed), range = Number(rangeKm), weight = Number(weightKg);
    if (![speed, range, weight].every((value) => Number.isFinite(value) && value > 0)) {
      showToast(isEn ? "Speed, range, and weight must be greater than zero." : "Kecepatan, jarak, dan berat harus lebih dari nol.", "error");
      return;
    }
    const id = scooterId || scooterIdFromNames(brand.trim(), model.trim());
    if (!id) {
      showToast(isEn ? "Brand and model are required." : "Merek dan model wajib diisi.", "error");
      return;
    }

    setSaving(true);
    const supabase = createClient();
    let uploadedPath: string | null = null;
    try {
      let nextImageUrl = removePhoto ? null : currentImageUrl;
      if (selectedFile) {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) throw new Error(isEn ? "Sign in again to upload the photo." : "Silakan login kembali untuk mengunggah foto.");
        const extension = selectedFile.type === "image/png" ? "png" : "jpg";
        uploadedPath = `${session.user.id}/${id}-${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("scooter-photos").upload(uploadedPath, selectedFile, {
          contentType: selectedFile.type,
          upsert: false,
          cacheControl: "31536000",
        });
        if (uploadError) throw uploadError;
        nextImageUrl = supabase.storage.from("scooter-photos").getPublicUrl(uploadedPath).data.publicUrl;
      }

      const payload = {
        id,
        brand: brand.trim(),
        model: model.trim(),
        category,
        max_speed_kmh: speed,
        range_km: range,
        motor_power: motorPower.trim() || "-",
        battery: battery.trim() || "-",
        weight_kg: weight,
        tire: tire.trim() || "-",
        image_url: nextImageUrl || ELECTRIC_SCOOTERS.find((scooter) => scooter.category === category)?.imageUrl || `/scooters/${category.toLowerCase()}.svg`,
      };
      const { error } = isEditing
        ? await supabase.from("scooters").update(payload).eq("id", id)
        : await supabase.from("scooters").insert(payload);
      if (error) throw error;

      const previousPhotoPath = scooterPhotoPathFromUrl(currentImageUrl);
      if (previousPhotoPath && previousPhotoPath !== uploadedPath && (selectedFile || removePhoto)) {
        const { error: removeError } = await supabase.storage.from("scooter-photos").remove([previousPhotoPath]);
        if (removeError) console.warn("Could not remove replaced scooter photo", removeError.message);
      }
      showToast(isEditing
        ? (isEn ? "Scooter updated." : "Detail skuter diperbarui.")
        : (isEn ? "Scooter added." : "Skuter ditambahkan."), "success");
      router.push("/scolist");
      router.refresh();
    } catch (error) {
      if (uploadedPath) await supabase.storage.from("scooter-photos").remove([uploadedPath]);
      showToast(error instanceof Error ? error.message : (isEn ? "Could not save scooter." : "Skuter gagal disimpan."), "error");
    } finally {
      setSaving(false);
    }
  };

  if (adminLoading || loading) {
    return <div className="flex min-h-[55dvh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[#37BD6B]" /></div>;
  }
  if (!isAdmin) {
    return <main className="page-container py-8"><p className="rounded-2xl bg-white p-4 text-sm text-[#768190]">{isEn ? "Admin access is required." : "Halaman ini hanya untuk admin."}</p></main>;
  }

  const fieldClass = "min-h-11 w-full rounded-xl border border-[#E0E5E9] bg-white px-3 py-2.5 text-sm text-[#1C1C1E] placeholder:text-[#929AA5] focus:border-[#37BD6B] focus:outline-none";
  const fields: Array<{ label: string; value: string; set: (value: string) => void; type?: string; min?: string; step?: string }> = [
    { label: isEn ? "Brand" : "Merek", value: brand, set: setBrand },
    { label: isEn ? "Model" : "Model", value: model, set: setModel },
    { label: isEn ? "Max speed (km/h)" : "Kecepatan maks (km/jam)", value: maxSpeed, set: setMaxSpeed, type: "number", min: "0.1", step: "any" },
    { label: isEn ? "Range (km)" : "Jarak tempuh (km)", value: rangeKm, set: setRangeKm, type: "number", min: "0.1", step: "any" },
    { label: isEn ? "Motor power" : "Daya motor", value: motorPower, set: setMotorPower },
    { label: isEn ? "Battery" : "Baterai", value: battery, set: setBattery },
    { label: isEn ? "Weight (kg)" : "Berat (kg)", value: weightKg, set: setWeightKg, type: "number", min: "0.1", step: "any" },
    { label: isEn ? "Tire" : "Ban", value: tire, set: setTire },
  ];

  return (
    <div className="min-h-dvh bg-[#F3F5F7] pb-[max(16px,calc(env(safe-area-inset-bottom)+6px))]">
      <header className="page-header-surface-fullbleed mx-auto w-full max-w-[402px] gap-4">
        <Link href="/scolist" aria-label={isEn ? "Back to Scolist" : "Kembali ke Scolist"} className="flex h-10 w-10 shrink-0 items-center justify-center"><ArrowLeft className="h-6 w-6 text-[#1C1C1E]" /></Link>
        <div className="min-w-0"><h1 className="page-title">{isEditing ? (isEn ? "Edit Scooter" : "Edit Skuter") : (isEn ? "Add Scooter" : "Tambah Skuter")}</h1><p className="text-xs text-[#768190]">{isEn ? "Scooter catalog details" : "Detail katalog skuter"}</p></div>
      </header>
      <main className="page-container pt-5">
        <form onSubmit={(event) => void handleSave(event)} className="space-y-4">
          <section className="rounded-2xl border border-[#E6EAEF] bg-white p-4 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
            <h2 className="mb-3 text-sm font-bold text-[#1C1C1E]">{isEn ? "Scooter photo" : "Foto skuter"}</h2>
            <div className="flex items-center gap-3">
              <div className="flex h-24 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#F3F5F7]">
                {imageUrl ? <img src={imageUrl} alt={isEn ? "Scooter preview" : "Pratinjau skuter"} className="h-full w-full object-contain" /> : <Bike className="h-9 w-9 text-[#929AA5]" />}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <label className="flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] px-3 text-xs font-semibold text-[#1C1C1E]">
                  <ImagePlus className="h-4 w-4 text-[#37BD6B]" />{isEn ? "Choose photo" : "Pilih foto"}
                  <input type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" className="sr-only" onChange={(event) => { choosePhoto(event.target.files?.[0] || null); event.currentTarget.value = ""; }} />
                </label>
                {(currentImageUrl || selectedFile) && <button type="button" onClick={() => { setSelectedFile(null); setRemovePhoto(true); }} className="inline-flex items-center gap-1.5 px-1 text-xs font-medium text-[#F06464]"><Trash2 className="h-3.5 w-3.5" />{isEn ? "Remove photo" : "Hapus foto"}</button>}
                <p className="text-[11px] leading-4 text-[#768190]">JPG / PNG · maks. 5 MB</p>
                {selectedFile && <p className="truncate text-[11px] text-[#247C4A]">{selectedFile.name}</p>}
              </div>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3 rounded-2xl border border-[#E6EAEF] bg-white p-4 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
            <label className="col-span-2 space-y-1.5"><span className="text-xs font-medium text-[#768190]">{isEn ? "Category" : "Kategori"}</span><select value={category} onChange={(event) => setCategory(event.target.value as ElectricScooter["category"])} className={fieldClass}>{SCOOTER_CATEGORIES.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
            {fields.map((field) => <label key={field.label} className="min-w-0 space-y-1.5"><span className="text-xs font-medium text-[#768190]">{field.label}</span><input required={Boolean(field.type)} type={field.type || "text"} min={field.min} step={field.step} value={field.value} onChange={(event) => field.set(event.target.value)} className={fieldClass} /></label>)}
          </section>

          <button type="submit" disabled={saving} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#37BD6B] px-4 text-sm font-bold text-white disabled:cursor-wait disabled:opacity-70">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{isEditing ? (isEn ? "Save Changes" : "Simpan Perubahan") : (isEn ? "Add Scooter" : "Tambah Skuter")}</button>
        </form>
      </main>
    </div>
  );
}
