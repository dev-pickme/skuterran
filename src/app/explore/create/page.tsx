"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  Copy,
  ImagePlus,
  Loader2,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PostPhotoCarousel } from "@/components/explore/PostPhotoCarousel";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { uploadExplorePhoto } from "@/lib/explore-media";
import { consumePendingFeedFiles } from "@/lib/pending-explore-upload";
import { useSavedLocations } from "@/hooks/useSavedLocations";
import { useToast } from "@/components/ui/Toast";

interface GalleryPhoto {
  id: string;
  file: File;
  previewUrl: string;
  aspect: number; // width / height
  panX: number; // -1..1
  panY: number; // -1..1
  zoom: number; // 1..2.5
}

const MAX_PHOTOS = 10;

async function readImageAspect(url: string): Promise<number> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve(img.height > 0 ? img.width / img.height : 1);
    };
    img.onerror = () => resolve(1);
    img.src = url;
  });
}

async function renderCroppedSquareFile(
  photo: GalleryPhoto,
  fitContain: boolean
): Promise<File> {
  if (fitContain) return photo.file;
  const target = 1080;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.max(target / img.width, target / img.height) * photo.zoom;
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const dx = (target - drawW) / 2 + photo.panX * ((drawW - target) / 2);
        const dy = (target - drawH) / 2 + photo.panY * ((drawH - target) / 2);

        const canvas = document.createElement("canvas");
        canvas.width = target;
        canvas.height = target;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(photo.file);
          return;
        }
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, target, target);
        ctx.drawImage(img, dx, dy, drawW, drawH);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(photo.file);
              return;
            }
            resolve(
              new File([blob], `post-${photo.id}.jpg`, { type: "image/jpeg" })
            );
          },
          "image/jpeg",
          0.92
        );
      } catch {
        resolve(photo.file);
      }
    };
    img.onerror = () => resolve(photo.file);
    img.src = photo.previewUrl;
  });
}

export default function ExploreCreatePage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { locations: savedLocations } = useSavedLocations();

  const [step, setStep] = useState<"pick" | "caption">("pick");
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhoto[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [multiSelect, setMultiSelect] = useState(false);
  const [fitContain, setFitContain] = useState(false);
  const [isDraggingCrop, setIsDraggingCrop] = useState(false);
  const [preparedPreviewUrls, setPreparedPreviewUrls] = useState<string[]>([]);

  const [caption, setCaption] = useState("");
  const [locationName, setLocationName] = useState("");
  const [showLocationInput, setShowLocationInput] = useState(false);
  const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const previewBoxRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
  } | null>(null);
  const photosRef = useRef<GalleryPhoto[]>([]);
  photosRef.current = galleryPhotos;
  const preparedUrlsRef = useRef<string[]>([]);
  preparedUrlsRef.current = preparedPreviewUrls;

  useEffect(() => {
    const initialFiles = consumePendingFeedFiles();
    if (initialFiles.length > 0) {
      void Promise.all(
        initialFiles.map(async (file, idx) => {
          const previewUrl = URL.createObjectURL(file);
          const aspect = await readImageAspect(previewUrl);
          return {
            id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
            file,
            previewUrl,
            aspect,
            panX: 0,
            panY: 0,
            zoom: 1,
          } satisfies GalleryPhoto;
        })
      ).then((added) => {
        setGalleryPhotos(added);
        if (added.length > 1) {
          setMultiSelect(true);
          setSelectedIds(added.map((a) => a.id).slice(0, MAX_PHOTOS));
        } else {
          setSelectedIds([added[0].id]);
        }
        setActiveId(added[0].id);
      });
    }

    if (isSupabaseConfigured()) {
      const supabase = createClient();
      void supabase.auth.getSession().then(async ({ data: { session } }) => {
        const uid = session?.user?.id;
        if (!uid) return;
        const { data } = await supabase
          .from("profiles")
          .select("avatar_url")
          .eq("id", uid)
          .maybeSingle();
        if (data?.avatar_url) setMyAvatarUrl(data.avatar_url as string);
      });
    }

    return () => {
      photosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      preparedUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const handleFilesPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (incoming.length === 0) return;

    const valid = incoming.filter((f) => !f.type || f.type.startsWith("image/"));
    if (valid.length === 0) {
      showToast("Please choose image files from gallery.", "error");
      return;
    }

    const added: GalleryPhoto[] = await Promise.all(
      valid.map(async (file) => {
        const previewUrl = URL.createObjectURL(file);
        const aspect = await readImageAspect(previewUrl);
        return {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl,
          aspect,
          panX: 0,
          panY: 0,
          zoom: 1,
        };
      })
    );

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
    if (!multiSelect) {
      setActiveId(photoId);
      setSelectedIds([photoId]);
      return;
    }
    if (activeId !== photoId && selectedIds.includes(photoId)) {
      // Tapping an already selected carousel item previews it first; tapping the active one deselects (Instagram behavior)
      setActiveId(photoId);
      return;
    }
    setActiveId(photoId);
    setSelectedIds((prev) => {
      if (prev.includes(photoId)) {
        const next = prev.filter((id) => id !== photoId);
        if (next.length > 0 && activeId === photoId) {
          setActiveId(next[next.length - 1]);
        }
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

  const selectedPhotos = useMemo(
    () =>
      selectedIds
        .map((id) => galleryPhotos.find((p) => p.id === id))
        .filter((p): p is GalleryPhoto => Boolean(p)),
    [selectedIds, galleryPhotos]
  );

  const activePhoto =
    galleryPhotos.find((p) => p.id === activeId) ?? selectedPhotos[0] ?? null;

  const updateActiveTransform = (patch: Partial<Pick<GalleryPhoto, "panX" | "panY" | "zoom">>) => {
    if (!activePhoto) return;
    setGalleryPhotos((prev) =>
      prev.map((p) => (p.id === activePhoto.id ? { ...p, ...patch } : p))
    );
  };

  const handleGoToCaption = async () => {
    if (selectedPhotos.length === 0) return;
    preparedUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    const renderedFiles = await Promise.all(
      selectedPhotos.map((p) => renderCroppedSquareFile(p, fitContain))
    );
    const urls = renderedFiles.map((file) => URL.createObjectURL(file));
    setPreparedPreviewUrls(urls);
    setStep("caption");
  };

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

      const croppedFiles = await Promise.all(
        selectedPhotos.map((p) => renderCroppedSquareFile(p, fitContain))
      );

      const uploadedUrls: string[] = [];
      for (const croppedFile of croppedFiles) {
        const url = await uploadExplorePhoto(user.id, croppedFile, "feed");
        uploadedUrls.push(url);
      }

      const { error } = await supabase.from("explore_posts").insert({
        user_id: user.id,
        username,
        avatar_url: avatarUrl,
        image_url: uploadedUrls[0],
        image_urls: uploadedUrls,
        caption: caption.trim(),
        location_name: locationName.trim() || null,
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

  // Compute exact 1:1 preview box layout matching canvas crop formula
  const previewStyle = useMemo(() => {
    if (!activePhoto || fitContain) return undefined;
    const baseW = activePhoto.aspect >= 1 ? 100 * activePhoto.aspect : 100;
    const baseH = activePhoto.aspect >= 1 ? 100 : 100 / activePhoto.aspect;
    const scaledW = baseW * activePhoto.zoom;
    const scaledH = baseH * activePhoto.zoom;
    const maxShiftX = (scaledW - 100) / 2;
    const maxShiftY = (scaledH - 100) / 2;
    return {
      width: `${scaledW}%`,
      height: `${scaledH}%`,
      left: `${50 + activePhoto.panX * maxShiftX}%`,
      top: `${50 + activePhoto.panY * maxShiftY}%`,
      transform: "translate(-50%, -50%)",
    } as React.CSSProperties;
  }, [activePhoto, fitContain]);

  const fillerCount = Math.max(0, 10 - galleryPhotos.length);

  return (
    <AppShell fullBleed hideNav>
      <div
        className={`relative mx-auto flex min-h-dvh w-full max-w-[402px] flex-col ${
          step === "pick" ? "bg-[#000000] text-white" : "bg-[#FFFFFF] text-[#1C1C1E]"
        }`}
      >
        {/* Hidden Native Pickers */}
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => void handleFilesPicked(e)}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => void handleFilesPicked(e)}
          className="hidden"
        />

        {step === "pick" ? (
          <>
            {/* Instagram New Post Top Bar */}
            <header className="sticky top-0 z-30 flex items-center justify-between bg-[#000000] px-3.5 pb-2.5 pt-[calc(env(safe-area-inset-top)+24px)]">
              <button
                type="button"
                onClick={() => router.push("/explore")}
                aria-label="Close"
                className="flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10"
              >
                <X className="h-6 w-6" />
              </button>

              <h1 className="text-[16px] font-bold tracking-tight text-white">
                New post
              </h1>

              <button
                type="button"
                disabled={selectedPhotos.length === 0}
                onClick={() => void handleGoToCaption()}
                className={`px-2 py-1 text-[15px] font-bold transition-colors ${
                  selectedPhotos.length > 0
                    ? "text-[#37BD6B] hover:text-[#4CD481]"
                    : "text-white/30"
                }`}
              >
                Next
              </button>
            </header>

            {/* Square 1:1 Crop / Preview Stage */}
            <div
              ref={previewBoxRef}
              onPointerDown={(e) => {
                if (!activePhoto || fitContain) return;
                dragStartRef.current = {
                  x: e.clientX,
                  y: e.clientY,
                  panX: activePhoto.panX,
                  panY: activePhoto.panY,
                };
                setIsDraggingCrop(true);
                e.currentTarget.setPointerCapture?.(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!dragStartRef.current || !activePhoto || fitContain) return;
                const box = previewBoxRef.current;
                const boxW = box?.clientWidth || 380;
                const sensitivity = 2.4 / Math.max(0.5, activePhoto.zoom);
                const nextPanX = Math.max(
                  -1,
                  Math.min(
                    1,
                    dragStartRef.current.panX +
                      ((e.clientX - dragStartRef.current.x) / boxW) * sensitivity
                  )
                );
                const nextPanY = Math.max(
                  -1,
                  Math.min(
                    1,
                    dragStartRef.current.panY +
                      ((e.clientY - dragStartRef.current.y) / boxW) * sensitivity
                  )
                );
                updateActiveTransform({ panX: nextPanX, panY: nextPanY });
              }}
              onPointerUp={() => {
                dragStartRef.current = null;
                setIsDraggingCrop(false);
              }}
              onPointerCancel={() => {
                dragStartRef.current = null;
                setIsDraggingCrop(false);
              }}
              className="relative aspect-square w-full overflow-hidden bg-[#121212] touch-none select-none"
            >
              {activePhoto ? (
                <>
                  {fitContain ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activePhoto.previewUrl}
                      alt="Selected preview"
                      draggable={false}
                      className="h-full w-full object-contain pointer-events-none"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activePhoto.previewUrl}
                      alt="Selected preview"
                      draggable={false}
                      style={previewStyle}
                      className="absolute max-w-none pointer-events-none"
                    />
                  )}

                  {/* Rule-of-thirds Instagram crop grid while dragging */}
                  {isDraggingCrop && !fitContain && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
                    >
                      {Array.from({ length: 9 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="border border-white/30"
                        />
                      ))}
                    </div>
                  )}

                  {/* Bottom-left Aspect Fit Toggle ([ ]) */}
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => setFitContain((v) => !v)}
                    aria-label="Toggle square crop or full fit"
                    className="absolute bottom-3 left-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>

                  {/* Zoom & Multi Counter Controls */}
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5"
                  >
                    {!fitContain && (
                      <div className="flex items-center gap-1 rounded-full bg-black/65 px-2 py-1 text-white backdrop-blur-sm">
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveTransform({
                              zoom: Math.max(1, Number((activePhoto.zoom - 0.25).toFixed(2))),
                            })
                          }
                          aria-label="Zoom out"
                          className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-white/15"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[28px] text-center text-[10px] font-bold tabular-nums">
                          {activePhoto.zoom.toFixed(1)}x
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveTransform({
                              zoom: Math.min(2.5, Number((activePhoto.zoom + 0.25).toFixed(2))),
                            })
                          }
                          aria-label="Zoom in"
                          className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-white/15"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                    {selectedPhotos.length > 1 && (
                      <span className="rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-sm">
                        {selectedPhotos.length} selected
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex h-full w-full flex-col items-center justify-center gap-2.5 text-white/85"
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10">
                    <ImagePlus className="h-7 w-7 text-[#37BD6B]" />
                  </div>
                  <span className="text-sm font-bold">
                    Tap to choose from Gallery
                  </span>
                  <span className="text-xs text-white/55">
                    Pick 1 or multiple photos for your feed
                  </span>
                </button>
              )}
            </div>

            {/* Recents v | Select Toolbar (1:1 Instagram) */}
            <div className="flex items-center justify-between bg-[#000000] px-4 py-2.5">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-[15px] font-bold text-white"
              >
                <span>Recents</span>
                <ChevronDown className="h-4 w-4 text-white/80" />
              </button>

              <button
                type="button"
                onClick={toggleMultiMode}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  multiSelect
                    ? "bg-[#37BD6B] text-white"
                    : "bg-[#262626] text-white"
                }`}
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Select</span>
              </button>
            </div>

            {/* 4-Column Dark Thumbnail Grid */}
            <div className="grid flex-1 auto-rows-[minmax(94px,1fr)] grid-cols-4 gap-[1.5px] bg-[#000000] pb-[calc(max(14px,env(safe-area-inset-bottom))+60px)]">
              {/* Cell 1: Camera */}
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                aria-label="Open camera"
                className="flex aspect-square flex-col items-center justify-center gap-1 bg-[#1C1C1E] text-white hover:bg-[#262629]"
              >
                <Camera className="h-6 w-6" />
              </button>

              {/* Cell 2: Gallery Add */}
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                aria-label="Add photos from gallery"
                className="flex aspect-square flex-col items-center justify-center gap-1 bg-[#141416] text-white hover:bg-[#1E1E22]"
              >
                <Plus className="h-6 w-6 text-[#37BD6B]" />
                <span className="text-[10px] font-bold text-white/75">
                  Gallery
                </span>
              </button>

              {/* Selected Photos */}
              {galleryPhotos.map((photo) => {
                const selIdx = selectedIds.indexOf(photo.id);
                const isSelected = selIdx >= 0;
                const isActive = activePhoto?.id === photo.id;

                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => toggleThumbnail(photo.id)}
                    className={`relative aspect-square overflow-hidden bg-[#141416] ${
                      isActive ? "opacity-65" : ""
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.previewUrl}
                      alt="Gallery thumbnail"
                      className="h-full w-full object-cover"
                    />
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-white/80"
                      />
                    )}
                    {multiSelect && (
                      <span
                        className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold ${
                          isSelected
                            ? "border-white bg-[#37BD6B] text-white"
                            : "border-white bg-black/45 text-transparent"
                        }`}
                      >
                        {isSelected ? selIdx + 1 : ""}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Visual grid placeholders like Instagram Recents */}
              {Array.from({ length: fillerCount }).map((_, idx) => (
                <button
                  key={`placeholder-${idx}`}
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  aria-label="Choose photo"
                  className="aspect-square bg-[#121214] transition-colors hover:bg-[#19191D]"
                />
              ))}
            </div>

            {/* Bottom Floating POST | STORY Switcher Pill (centered like Story screen) */}
            <div className="pointer-events-none fixed inset-x-0 bottom-[max(14px,calc(env(safe-area-inset-bottom)+4px))] z-40 mx-auto flex w-full max-w-[402px] justify-center px-4">
              <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-[#1C1C1E]/95 p-1 text-[11px] font-bold tracking-wider backdrop-blur-md shadow-xl">
                <span className="rounded-full bg-white/12 px-3.5 py-1.5 text-white">
                  POST
                </span>
                <Link
                  href="/explore/story"
                  className="rounded-full px-3.5 py-1.5 text-white/55 transition-colors hover:text-white"
                >
                  STORY
                </Link>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Step 2: Instagram Caption, Location & Share Screen */}
            <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#EFEFEF] bg-[#FFFFFF] px-4 pb-3 pt-[calc(env(safe-area-inset-top)+24px)]">
              <button
                type="button"
                onClick={() => setStep("pick")}
                aria-label="Back to photo selection"
                className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-[#1C1C1E] hover:bg-[#F3F5F7]"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>

              <h1 className="page-title text-[#1C1C1E]">New post</h1>

              <div className="w-8" aria-hidden="true" />
            </header>

            <form
              id="explore-caption-form"
              onSubmit={handlePublish}
              className="flex flex-1 flex-col justify-between pb-[max(16px,calc(env(safe-area-inset-bottom)+4px))]"
            >
              <div>
                {/* Preview Carousel */}
                <PostPhotoCarousel
                  images={
                    preparedPreviewUrls.length > 0
                      ? preparedPreviewUrls
                      : selectedPhotos.map((p) => p.previewUrl)
                  }
                  alt="New post photos"
                />

                {/* Instagram Caption Row (Avatar + Borderless Textarea) */}
                <div className="flex items-start gap-3 border-b border-[#EFEFEF] px-4 py-3.5">
                  {myAvatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={myAvatarUrl}
                      alt="Your avatar"
                      className="mt-0.5 h-8 w-8 shrink-0 rounded-full border border-[#E0E5E9] object-cover"
                    />
                  ) : (
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E7EAEE] text-[11px] font-bold text-[#37BD6B]">
                      @
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <textarea
                      rows={3}
                      autoFocus
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      maxLength={500}
                      placeholder="Write a caption..."
                      className="w-full resize-none bg-transparent text-sm leading-relaxed text-[#1C1C1E] placeholder-[#929AA5] focus:outline-none"
                    />
                    <p className="text-right text-[10px] tabular-nums text-[#929AA5]">
                      {caption.length}/500
                    </p>
                  </div>
                </div>

                {/* Instagram "Add location" Row */}
                <div className="border-b border-[#EFEFEF] px-4 py-3">
                  {!showLocationInput && !locationName ? (
                    <button
                      type="button"
                      onClick={() => setShowLocationInput(true)}
                      className="flex w-full items-center justify-between text-left text-sm font-medium text-[#1C1C1E]"
                    >
                      <span className="flex items-center gap-2.5">
                        <MapPin className="h-4 w-4 text-[#768190]" />
                        <span>Add location</span>
                      </span>
                      <Plus className="h-4 w-4 text-[#768190]" />
                    </button>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 shrink-0 text-[#37BD6B]" />
                        <input
                          type="text"
                          value={locationName}
                          onChange={(e) => setLocationName(e.target.value)}
                          placeholder="Enter location (e.g. Senopati, Jakarta)"
                          maxLength={80}
                          className="min-w-0 flex-1 bg-transparent text-sm text-[#1C1C1E] placeholder-[#929AA5] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setLocationName("");
                            setShowLocationInput(false);
                          }}
                          aria-label="Clear location"
                          className="flex h-7 w-7 items-center justify-center rounded-full text-[#768190] hover:bg-[#F3F5F7]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {savedLocations.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {savedLocations.slice(0, 5).map((loc) => (
                            <button
                              key={loc.id}
                              type="button"
                              onClick={() => setLocationName(loc.name)}
                              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                locationName === loc.name
                                  ? "border-[#37BD6B] bg-[#37BD6B]/10 text-[#37BD6B]"
                                  : "border-[#E0E5E9] bg-[#FAFAFA] text-[#768190]"
                              }`}
                            >
                              {loc.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-[#EFEFEF] bg-white px-4 pt-3">
                <button
                  type="submit"
                  disabled={submitting || selectedPhotos.length === 0}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#37BD6B] text-sm font-bold text-white shadow-sm transition-opacity disabled:opacity-45"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{submitting ? "Sharing..." : "Share"}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </AppShell>
  );
}
