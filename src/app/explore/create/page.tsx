"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  Copy,
  ImagePlus,
  Loader2,
  Maximize2,
  Plus,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { uploadExplorePhoto } from "@/lib/explore-media";
import { useToast } from "@/components/ui/Toast";

interface GalleryPhoto {
  id: string;
  file: File;
  previewUrl: string;
}

const MAX_PHOTOS = 10;

export default function ExploreCreatePage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [step, setStep] = useState<"pick" | "caption">("pick");
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhoto[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [multiSelect, setMultiSelect] = useState(false);
  const [fitContain, setFitContain] = useState(false);
  const [caption, setCaption] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef<GalleryPhoto[]>([]);
  photosRef.current = galleryPhotos;

  useEffect(() => {
    return () => {
      photosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, []);

  const handleFilesPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (incoming.length === 0) return;

    const valid = incoming.filter((f) => !f.type || f.type.startsWith("image/"));
    if (valid.length === 0) {
      showToast("Please choose image files from gallery.", "error");
      return;
    }

    const added: GalleryPhoto[] = valid.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setGalleryPhotos((prev) => [...added, ...prev]);

    if (multiSelect || added.length > 1) {
      setMultiSelect(true);
      setSelectedIds((prev) => {
        const merged = [...prev, ...added.map((a) => a.id)];
        return merged.slice(0, MAX_PHOTOS);
      });
    } else {
      setSelectedIds([added[0].id]);
    }
    setActiveId(added[0].id);
  };

  const toggleThumbnail = (photoId: string) => {
    setActiveId(photoId);
    if (!multiSelect) {
      setSelectedIds([photoId]);
      return;
    }
    setSelectedIds((prev) => {
      if (prev.includes(photoId)) {
        const next = prev.filter((id) => id !== photoId);
        return next;
      }
      if (prev.length >= MAX_PHOTOS) {
        showToast(`Maximum ${MAX_PHOTOS} photos per post.`, "info");
        return prev;
      }
      return [...prev, photoId];
    });
  };

  const toggleMultiMode = () => {
    setMultiSelect((prev) => {
      const next = !prev;
      if (!next && activeId) {
        setSelectedIds([activeId]);
      } else if (next && selectedIds.length === 0 && activeId) {
        setSelectedIds([activeId]);
      }
      return next;
    });
  };

  const selectedPhotos = selectedIds
    .map((id) => galleryPhotos.find((p) => p.id === id))
    .filter((p): p is GalleryPhoto => Boolean(p));

  const activePhoto =
    galleryPhotos.find((p) => p.id === activeId) ?? selectedPhotos[0] ?? null;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPhotos.length === 0) {
      showToast("Please select at least 1 photo.", "error");
      return;
    }
    if (!isSupabaseConfigured()) {
      showToast("Supabase is not configured.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) {
        showToast("Please sign in first.", "error");
        return;
      }

      const { data: prof } = await supabase
        .from("profiles")
        .select("username, avatar_url")
        .eq("id", user.id)
        .maybeSingle();

      const username =
        prof?.username?.trim() ||
        user.user_metadata?.username ||
        user.email?.split("@")[0] ||
        "Rider";
      const avatarUrl = prof?.avatar_url ?? null;

      const uploadedUrls: string[] = [];
      for (const item of selectedPhotos) {
        const url = await uploadExplorePhoto(user.id, item.file, "feed");
        uploadedUrls.push(url);
      }

      const { error } = await supabase.from("explore_posts").insert({
        user_id: user.id,
        username,
        avatar_url: avatarUrl,
        image_url: uploadedUrls[0],
        image_urls: uploadedUrls,
        caption: caption.trim(),
      });
      if (error) {
        showToast(error.message, "error");
        return;
      }

      showToast("Posted to Explore!", "success");
      router.push("/explore");
      router.refresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to publish post.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell fullBleed hideNav>
      <div className="mx-auto flex min-h-dvh w-full max-w-[402px] flex-col bg-[#F3F5F7]">
        {/* Hidden Native Pickers */}
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFilesPicked}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFilesPicked}
          className="hidden"
        />

        {step === "pick" ? (
          <>
            {/* Top Bar: X | New post | Next */}
            <header className="page-header-surface-fullbleed sticky top-0 z-30 flex items-center justify-between border-b border-[#E0E5E9] bg-[#FFFFFF] pb-2">
              <button
                type="button"
                onClick={() => router.push("/explore")}
                aria-label="Close"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F3F5F7] text-[#1C1C1E]"
              >
                <X className="h-5 w-5" />
              </button>

              <h1 className="page-title text-[#1C1C1E]">New post</h1>

              <button
                type="button"
                disabled={selectedPhotos.length === 0}
                onClick={() => setStep("caption")}
                className={`rounded-full px-4 py-1.5 text-sm font-bold transition-colors ${
                  selectedPhotos.length > 0
                    ? "bg-[#37BD6B] text-white"
                    : "bg-[#E7EAEE] text-[#929AA5]"
                }`}
              >
                Next
              </button>
            </header>

            {/* Large Preview Box */}
            <div className="relative aspect-square w-full overflow-hidden bg-[#1C1C1E]">
              {activePhoto ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activePhoto.previewUrl}
                    alt="Selected preview"
                    className={`h-full w-full ${
                      fitContain ? "object-contain" : "object-cover"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setFitContain((v) => !v)}
                    aria-label="Toggle aspect fit"
                    className="absolute bottom-3 left-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                  {selectedPhotos.length > 1 && (
                    <span className="absolute bottom-3 right-3 rounded-full bg-black/65 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-xs">
                      {selectedPhotos.length} selected
                    </span>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex h-full w-full flex-col items-center justify-center gap-2.5 text-white/85"
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10">
                    <ImagePlus className="h-7 w-7 text-[#B6FF29]" />
                  </div>
                  <span className="text-sm font-bold">
                    Tap to choose from Gallery
                  </span>
                  <span className="text-xs text-white/60">
                    Select 1 or multiple photos
                  </span>
                </button>
              )}
            </div>

            {/* Recents > | Select Toolbar */}
            <div className="flex items-center justify-between border-y border-[#E0E5E9] bg-[#FFFFFF] px-4 py-2.5">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-sm font-bold text-[#1C1C1E]"
              >
                <span>Recents</span>
                <ChevronDown className="h-4 w-4 text-[#768190]" />
              </button>

              <button
                type="button"
                onClick={toggleMultiMode}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  multiSelect
                    ? "border-[#37BD6B] bg-[#37BD6B] text-white"
                    : "border-[#E0E5E9] bg-[#F3F5F7] text-[#1C1C1E]"
                }`}
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Select</span>
              </button>
            </div>

            {/* 4-Column Thumbnail Grid (Camera + Gallery Picker + Selected Thumbnails) */}
            <div className="grid flex-1 auto-rows-[minmax(94px,1fr)] grid-cols-4 gap-0.5 bg-[#E0E5E9] pb-[calc(env(safe-area-inset-bottom)+16px)]">
              {/* Cell 1: Camera */}
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                aria-label="Open camera"
                className="flex aspect-square flex-col items-center justify-center gap-1 bg-[#1C1C1E] text-white"
              >
                <Camera className="h-6 w-6" />
              </button>

              {/* Cell 2: Open Device Gallery */}
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                aria-label="Add photos from gallery"
                className="flex aspect-square flex-col items-center justify-center gap-1 bg-[#FAFAFA] text-[#1C1C1E] hover:bg-[#E7EAEE]"
              >
                <Plus className="h-6 w-6 text-[#37BD6B]" />
                <span className="text-[10px] font-bold text-[#768190]">
                  Gallery
                </span>
              </button>

              {/* Remaining Cells: Picked Gallery Photos */}
              {galleryPhotos.map((photo) => {
                const selIdx = selectedIds.indexOf(photo.id);
                const isSelected = selIdx >= 0;
                const isActive = activePhoto?.id === photo.id;

                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => toggleThumbnail(photo.id)}
                    className={`relative aspect-square overflow-hidden bg-[#FAFAFA] ${
                      isActive ? "ring-2 ring-inset ring-[#37BD6B]" : ""
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.previewUrl}
                      alt="Gallery thumbnail"
                      className={`h-full w-full object-cover ${
                        isActive ? "opacity-90" : ""
                      }`}
                    />
                    {multiSelect && (
                      <span
                        className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold ${
                          isSelected
                            ? "border-white bg-[#37BD6B] text-white"
                            : "border-white bg-black/40 text-transparent"
                        }`}
                      >
                        {isSelected ? selIdx + 1 : ""}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            {/* Step 2: Caption Screen */}
            <header className="page-header-surface-fullbleed sticky top-0 z-30 flex items-center justify-between border-b border-[#E0E5E9] bg-[#FFFFFF] pb-2">
              <button
                type="button"
                onClick={() => setStep("pick")}
                aria-label="Back to photo selection"
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#1C1C1E] hover:bg-[#F3F5F7]"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>

              <h1 className="page-title text-[#1C1C1E]">New post</h1>

              <div className="w-10" aria-hidden="true" />
            </header>

            <form
              id="explore-caption-form"
              onSubmit={handlePublish}
              className="flex flex-1 flex-col justify-between p-4 pb-[calc(env(safe-area-inset-bottom)+24px)]"
            >
              <div className="space-y-4">
                {/* Preview Strip */}
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {selectedPhotos.map((item, idx) => (
                    <div
                      key={item.id}
                      className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl border border-[#E0E5E9] bg-[#E7EAEE]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.previewUrl}
                        alt={`Photo ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {selectedPhotos.length > 1 && (
                        <span className="absolute right-1.5 top-1.5 rounded-full bg-black/65 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {idx + 1}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {/* Caption Input */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#768190]">
                    Caption
                  </label>
                  <textarea
                    rows={5}
                    autoFocus
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    maxLength={500}
                    placeholder="Write a caption..."
                    className="w-full rounded-2xl border border-[#E0E5E9] bg-[#FFFFFF] p-3.5 text-sm text-[#1C1C1E] placeholder-[#768190] focus:border-[#37BD6B] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || selectedPhotos.length === 0}
                className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#37BD6B] text-sm font-bold text-white shadow-sm transition-opacity disabled:opacity-45"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{submitting ? "Sharing..." : "Share"}</span>
              </button>
            </form>
          </>
        )}
      </div>
    </AppShell>
  );
}
