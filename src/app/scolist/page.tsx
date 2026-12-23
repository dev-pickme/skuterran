"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bike, Loader2, Plus, Search, SlidersHorizontal, Pencil, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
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
  const [categoryFilter, setCategoryFilter] = useState("all");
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
      <div className="min-h-dvh bg-[#F3F5F7] pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <header className="page-header-surface-fullbleed mx-auto w-full max-w-[402px] justify-between gap-3">
          <div className="min-w-0"><h1 className="page-title">Scolist</h1><p className="text-xs text-[#768190]">{isEn ? "Scooter catalog management" : "Kelola katalog skuter"}</p></div>
          <Link href="/scolist/new" className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#37BD6B] px-3 text-xs font-bold text-white"><Plus className="h-4 w-4" />{isEn ? "Add" : "Tambah"}</Link>
        </header>
        <main className="page-container space-y-4 pt-5">
          <label className="flex h-11 items-center gap-2 rounded-xl border border-[#E0E5E9] bg-white px-3 text-xs font-normal text-[#768190]"><Search className="h-4 w-4 shrink-0" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isEn ? "Search scooters" : "Cari skuter"} className="min-w-0 flex-1 bg-transparent text-xs font-normal text-[#1C1C1E] outline-none placeholder:text-[#929AA5]" /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="relative"><SlidersHorizontal className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#768190]" /><select value={brandFilter} onChange={(event) => setBrandFilter(event.target.value)} className="h-10 w-full appearance-none rounded-xl border border-[#E0E5E9] bg-white pl-8 pr-2 text-xs text-[#1C1C1E]"><option value="all">{isEn ? "All brands" : "Semua merek"}</option>{brands.map((brand) => <option value={brand} key={brand}>{brand}</option>)}</select></label>
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="h-10 rounded-xl border border-[#E0E5E9] bg-white px-2.5 text-xs text-[#1C1C1E]"><option value="all">{isEn ? "All categories" : "Semua kategori"}</option>{["Commuter", "Performance", "Off-Road", "Compact"].map((category) => <option value={category} key={category}>{category}</option>)}</select>
          </div>
          <p className="text-xs text-[#768190]">{filtered.length} {isEn ? "scooters" : "skuter"}</p>
          {filtered.length === 0 ? <div className="rounded-2xl border border-dashed border-[#E0E5E9] bg-white px-4 py-10 text-center text-sm text-[#768190]">{isEn ? "No scooters found." : "Skuter tidak ditemukan."}</div> : <div className="space-y-3">{filtered.map((scooter) => <article key={scooter.id} className="flex gap-3 rounded-2xl border border-[#E0E5E9] bg-white p-3">
            <div className="flex h-[82px] w-[92px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#F3F5F7]">{scooter.imageUrl ? <img src={scooter.imageUrl} alt={`${scooter.brand} ${scooter.model}`} className="h-full w-full object-contain" /> : <Bike className="h-8 w-8 text-[#929AA5]" />}</div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-[11px] font-semibold text-[#37BD6B]">{scooter.brand} · {scooter.category}</p><h2 className="mt-0.5 line-clamp-2 text-sm font-bold leading-5 text-[#1C1C1E]">{scooter.model}</h2></div><div className="flex shrink-0 gap-1"><Link href={`/scolist/edit/${encodeURIComponent(scooter.id)}`} aria-label={isEn ? "Edit scooter" : "Edit skuter"} className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F3F5F7] text-[#37BD6B]"><Pencil className="h-4 w-4" /></Link><button type="button" disabled={busy} onClick={() => setPendingDelete(scooter)} aria-label={isEn ? "Delete scooter" : "Hapus skuter"} className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F3F5F7] text-[#F06464] disabled:opacity-50"><Trash2 className="h-4 w-4" /></button></div></div>
              <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] leading-4 text-[#768190]"><span>{isEn ? "Speed" : "Kecepatan"}: <b className="font-semibold text-[#1C1C1E]">{scooter.maxSpeedKmh} km/h</b></span><span>{isEn ? "Range" : "Jarak"}: <b className="font-semibold text-[#1C1C1E]">{scooter.rangeKm} km</b></span><span className="truncate">{isEn ? "Motor" : "Motor"}: <b className="font-semibold text-[#1C1C1E]">{scooter.motorPower}</b></span><span>{isEn ? "Weight" : "Berat"}: <b className="font-semibold text-[#1C1C1E]">{scooter.weightKg} kg</b></span></div>
            </div>
          </article>)}</div>}
        </main>
      </div>
      <ConfirmDeleteDialog open={Boolean(pendingDelete)} title={isEn ? "Delete scooter?" : "Hapus skuter?"} message={isEn ? "This scooter will be removed from the catalog." : "Skuter ini akan dihapus dari katalog."} cancelLabel={isEn ? "Cancel" : "Batal"} confirmLabel={busy ? (isEn ? "Deleting…" : "Menghapus…") : (isEn ? "Delete" : "Hapus")} onCancel={() => { if (!busy) setPendingDelete(null); }} onConfirm={() => { if (!busy) void deleteScooter(); }} />
    </AppShell>
  );
}
