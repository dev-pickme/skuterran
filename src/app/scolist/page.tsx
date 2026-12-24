"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bike, Loader2, Search, SlidersHorizontal, Pencil, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { ConfirmDeleteDialog } from "@/components/ui/ConfirmDeleteDialog";
import { useSkuterranAdmin } from "@/hooks/useSkuterranAdmin";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { mapScooterRow, scooterPhotoPathFromUrl } from "@/lib/scooter-catalog";
import type { ElectricScooter } from "@/data/scooters";

export default function ScolistPage() {
  const { isAdmin, loading: adminLoading } = useSkuterranAdmin();
  const { settings } = useUserSettings();
  const { showToast } = useToast();
  const isEn = settings.language === "en";
  const [scooters, setScooters] = useState<ElectricScooter[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [brandFilter, setBrandFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("Commuter");
  const [pendingDelete, setPendingDelete] = useState<ElectricScooter | null>(null);
  const [busy, setBusy] = useState(false);

  const loadScooters = useCallback(async () => {
    if (!isAdmin || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    const { data, error } = await createClient().from("scooters").select("*").order("brand").order("model");
    if (error) showToast(error.message, "error");
    else setScooters((data ?? []).map((row) => mapScooterRow(row as Record<string, unknown>)));
    setLoading(false);
  }, [isAdmin, showToast]);

  useEffect(() => {
    if (!adminLoading) void loadScooters();
  }, [adminLoading, loadScooters]);

  const brands = useMemo(() => [...new Set(scooters.map((scooter) => scooter.brand))].sort((a, b) => a.localeCompare(b)), [scooters]);
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return scooters.filter((scooter) => {
      const matchesText = !term || `${scooter.brand} ${scooter.model} ${scooter.category}`.toLowerCase().includes(term);
      return matchesText && (brandFilter === "all" || scooter.brand === brandFilter) && (categoryFilter === "all" || scooter.category === categoryFilter);
    });
  }, [brandFilter, categoryFilter, query, scooters]);

  const deleteScooter = async () => {
    if (!pendingDelete) return;
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.from("scooters").delete().eq("id", pendingDelete.id);
    if (error) {
      showToast(error.message, "error");
      setBusy(false);
      return;
    }
    const photoPath = scooterPhotoPathFromUrl(pendingDelete.imageUrl);
    if (photoPath) {
      const { error: photoError } = await supabase.storage.from("scooter-photos").remove([photoPath]);
      if (photoError) console.warn("Could not remove scooter photo", photoError.message);
    }
    setScooters((current) => current.filter((scooter) => scooter.id !== pendingDelete.id));
    setPendingDelete(null);
    setBusy(false);
    showToast(isEn ? "Scooter deleted." : "Skuter dihapus.", "success");
  };

  if (adminLoading || loading) return <AppShell hideNav><div className="flex min-h-[50dvh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[#37BD6B]" /></div></AppShell>;
  if (!isAdmin) return <AppShell hideNav><main className="page-container py-8"><p className="rounded-2xl bg-white p-4 text-sm text-[#768190]">{isEn ? "Admin access is required." : "Halaman ini hanya untuk admin."}</p></main></AppShell>;

  return (
    <AppShell hideNav>
      <div className="page-section-stack min-w-0 pb-16">
        <PageHeader
          backHref="/home"
          backLabel={isEn ? "Back to Home" : "Kembali ke Home"}
          title="Scolist"
        />
        <div className="space-y-4">
          <label className="flex h-10 items-center gap-2 rounded-full border border-[#E6EAEF] bg-white px-3 text-xs font-normal text-[#768190] shadow-[0_2px_8px_rgba(28,28,30,0.03)]"><Search className="h-4 w-4 shrink-0 text-[#37BD6B]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isEn ? "Search scooters" : "Cari skuter"} className="min-w-0 flex-1 bg-transparent text-xs font-normal text-[#1C1C1E] outline-none placeholder:text-[#929AA5]" /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="relative"><SlidersHorizontal className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#768190]" /><select value={brandFilter} onChange={(event) => setBrandFilter(event.target.value)} className="h-10 w-full appearance-none rounded-full border border-[#E6EAEF] bg-white pl-8 pr-2 text-xs text-[#1C1C1E] shadow-[0_2px_8px_rgba(28,28,30,0.03)]"><option value="all">{isEn ? "All brands" : "Semua merek"}</option>{brands.map((brand) => <option value={brand} key={brand}>{brand}</option>)}</select></label>
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="h-10 rounded-full border border-[#E6EAEF] bg-white px-3 text-xs text-[#1C1C1E] shadow-[0_2px_8px_rgba(28,28,30,0.03)]"><option value="all">{isEn ? "All categories" : "Semua kategori"}</option>{["Commuter", "Performance", "Off-Road", "Compact"].map((category) => <option value={category} key={category}>{category}</option>)}</select>
          </div>
          <p className="text-xs text-[#768190]">{filtered.length} {isEn ? "scooters" : "skuter"}</p>
          {filtered.length === 0 ? <div className="rounded-2xl border border-dashed border-[#E0E5E9] bg-white px-4 py-10 text-center text-sm text-[#768190]">{isEn ? "No scooters found." : "Skuter tidak ditemukan."}</div> : <div className="space-y-3">{filtered.map((scooter) => {
            const details = [
              { label: isEn ? "Speed" : "Kecepatan", value: `${scooter.maxSpeedKmh} km/h` },
              { label: isEn ? "Range" : "Jarak", value: `${scooter.rangeKm} km` },
              { label: isEn ? "Motor" : "Motor", value: scooter.motorPower },
              { label: isEn ? "Battery" : "Baterai", value: scooter.battery },
              { label: isEn ? "Weight" : "Berat", value: `${scooter.weightKg} kg` },
              { label: isEn ? "Tire" : "Ban", value: scooter.tire },
            ];
            return <article key={scooter.id} className="rounded-2xl border border-[#E6EAEF] bg-white p-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="line-clamp-2 text-sm font-bold leading-[18px] text-[#1C1C1E]">{scooter.model}</h2>
                  <p className="mt-0.5 truncate text-[11px] leading-4 text-[#37BD6B]">{scooter.brand} · {scooter.category}</p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Link href={`/scolist/edit/${encodeURIComponent(scooter.id)}`} aria-label={isEn ? "Edit scooter" : "Edit skuter"} className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#37BD6B] text-white"><Pencil className="h-4 w-4" /></Link>
                  <button type="button" disabled={busy} onClick={() => setPendingDelete(scooter)} aria-label={isEn ? "Delete scooter" : "Hapus skuter"} className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F06464] text-white disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
              <div className="mt-2.5 flex min-h-[132px] items-center gap-2.5 rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] p-2.5">
                <div className="flex aspect-square w-[80px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white">{scooter.imageUrl ? <img src={scooter.imageUrl} alt={`${scooter.brand} ${scooter.model}`} className="h-full w-full object-contain" /> : <Bike className="h-8 w-8 text-[#929AA5]" />}</div>
                <dl className="min-w-0 flex-1 space-y-0.5">
                  {details.map((detail) => <div key={detail.label} className="flex min-w-0 items-baseline gap-1 text-[10px] leading-[14px]">
                    <dt className="shrink-0 text-[#768190]">{detail.label}</dt>
                    <dd className="min-w-0 truncate font-semibold text-[#1C1C1E]" title={detail.value}>{detail.value}</dd>
                  </div>)}
                </dl>
              </div>
            </article>;
          })}</div>}
        </div>
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[402px] bg-[#F3F5F7]/95 px-6 pb-[max(16px,calc(env(safe-area-inset-bottom)+6px))] pt-3 backdrop-blur-sm">
        <Link href="/scolist/new" className="pointer-events-auto flex h-[42px] w-full items-center justify-center rounded-xl bg-[#37BD6B] text-xs font-bold text-white">
          {isEn ? "Add New Scooter" : "Tambah Skuter Baru"}
        </Link>
      </div>
      <ConfirmDeleteDialog open={Boolean(pendingDelete)} title={isEn ? "Delete scooter?" : "Hapus skuter?"} message={isEn ? "This scooter will be removed from the catalog." : "Skuter ini akan dihapus dari katalog."} cancelLabel={isEn ? "Cancel" : "Batal"} confirmLabel={busy ? (isEn ? "Deleting…" : "Menghapus…") : (isEn ? "Delete" : "Hapus")} onCancel={() => { if (!busy) setPendingDelete(null); }} onConfirm={() => { if (!busy) void deleteScooter(); }} />
    </AppShell>
  );
}
