"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  MapPin,
  Trash2,
  User,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDeleteDialog } from "@/components/ui/ConfirmDeleteDialog";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { getPostImages, uploadExplorePhoto } from "@/lib/explore-media";
import { useSavedLocations } from "@/hooks/useSavedLocations";
import { useToast } from "@/components/ui/Toast";

interface NewPhotoItem {
  id: string;
  file: File;
  previewUrl: string;
}

interface CarouselSlide {
  key: string;
  src: string;
  kind: "existing" | "new";
  index: number;
}

const MAX_PHOTOS = 10;

export default function EditExplorePostPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { showToast } = useToast();
  const { locations: savedLocations } = useSavedLocations();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [authorUsername, setAuthorUsername] = useState("Rider");
  const [authorAvatarUrl, setAuthorAvatarUrl] = useState<string | null>(null);

  const [initialUrls, setInitialUrls] = useState<string[]>([]);
  const [existingUrls, setExistingUrls] = useState<string[]>([]);
  const [newPhotos, setNewPhotos] = useState<NewPhotoItem[]>([]);

  const [initialCaption, setInitialCaption] = useState("");
  const [caption, setCaption] = useState("");
  const [initialLocation, setInitialLocation] = useState("");
  const [locationName, setLocationName] = useState("");
  const [showLocationEditor, setShowLocationEditor] = useState(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<CarouselSlide | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const newPhotosRef = useRef<NewPhotoItem[]>([]);
  newPhotosRef.current = newPhotos;

  useEffect(() => {
    const loadPost = async () => {
      if (!isSupabaseConfigured() || !params?.id) {
        setLoading(false);
        return;
      }
      try {
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const uid = session?.user?.id ?? null;
        setUserId(uid);

        const { data, error } = await supabase
          .from("explore_posts")
          .select("*")
          .eq("id", params.id)
          .single();

        if (error || !data || data.user_id !== uid) {
          showToast("Post not found or you cannot edit it.", "error");
          router.replace("/explore");
          return;
        }

        const imgs = getPostImages(data);
        const loadedCaption = (data.caption as string) || "";
        const loadedLocation = (data.location_name as string) || "";

        setInitialUrls(imgs);
        setExistingUrls(imgs);
        setInitialCaption(loadedCaption);
        setCaption(loadedCaption);
        setInitialLocation(loadedLocation);
        setLocationName(loadedLocation);

        let resolvedUsername =
          typeof data.username === "string" && data.username.trim()
            ? data.username.trim()
            : "";
        let resolvedAvatar =
          typeof data.avatar_url === "string" && data.avatar_url
            ? data.avatar_url
            : null;

        if ((!resolvedUsername || !resolvedAvatar) && uid) {
          const { data: prof } = await supabase
            .from("profiles")
            .select("username, avatar_url")
            .eq("id", uid)
            .maybeSingle();
          if (!resolvedUsername && prof?.username) {
            resolvedUsername = String(prof.username).trim();
          }
          if (!resolvedAvatar && prof?.avatar_url) {
            resolvedAvatar = String(prof.avatar_url);
          }
        }

        setAuthorUsername(
          resolvedUsername ||
            session?.user?.email?.split("@")[0] ||
            "Rider"
        );
        setAuthorAvatarUrl(resolvedAvatar);
      } finally {
        setLoading(false);
      }
    };
    void loadPost();
  }, [params?.id, router, showToast]);

  useEffect(() => {
    return () => {
      newPhotosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, []);

  const slides: CarouselSlide[] = useMemo(
    () => [
      ...existingUrls.map((url, index) => ({
        key: `existing-${url}-${index}`,
        src: url,
        kind: "existing" as const,
        index,
      })),
      ...newPhotos.map((item, index) => ({
        key: `new-${item.id}`,
        src: item.previewUrl,
        kind: "new" as const,
        index,
      })),
    ],
    [existingUrls, newPhotos]
  );

  useEffect(() => {
    if (slides.length > 0 && activeIndex >= slides.length) {
      setActiveIndex(slides.length - 1);
    }
  }, [activeIndex, slides.length]);

  const totalCount = slides.length;
  const photosChanged =
    newPhotos.length > 0 ||
    existingUrls.length !== initialUrls.length ||
    existingUrls.some((url, idx) => url !== initialUrls[idx]);
  const hasChanges =
    photosChanged ||
    caption.trim() !== initialCaption.trim() ||
    locationName.trim() !== initialLocation.trim();

  const scrollToSlide = (nextIdx: number) => {
    const el = scrollRef.current;
    if (!el || slides.length === 0) return;
    const clamped = Math.max(0, Math.min(slides.length - 1, nextIdx));
    el.scrollTo({
      left: clamped * el.clientWidth,
      behavior: "smooth",
    });
    setActiveIndex(clamped);
  };

  const handleCarouselScroll = () => {
    const el = scrollRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeIndex && idx >= 0 && idx < slides.length) {
      setActiveIndex(idx);
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (incoming.length === 0) return;

    const remaining = MAX_PHOTOS - totalCount;
    if (remaining <= 0) {
      showToast(`Maximum ${MAX_PHOTOS} photos per post.`, "info");
      return;
    }

    const valid = incoming
      .filter((f) => !f.type || f.type.startsWith("image/"))
      .slice(0, remaining);
    if (valid.length === 0) {
      showToast("Please choose image files.", "error");
      return;
    }

    const targetIndex = totalCount;
    setNewPhotos((prev) => [
      ...prev,
      ...valid.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      })),
    ]);

    window.setTimeout(() => {
      const el = scrollRef.current;
      if (!el) return;
      el.scrollTo({
        left: targetIndex * el.clientWidth,
        behavior: "smooth",
      });
      setActiveIndex(targetIndex);
    }, 60);
  };

  const handleConfirmRemoveSlide = () => {
    if (!deleteTarget || totalCount <= 1) {
      setDeleteTarget(null);
      return;
    }
    if (deleteTarget.kind === "existing") {
      setExistingUrls((prev) => prev.filter((_, i) => i !== deleteTarget.index));
    } else {
      setNewPhotos((prev) => {
        const target = prev[deleteTarget.index];
        if (target) URL.revokeObjectURL(target.previewUrl);
        return prev.filter((_, i) => i !== deleteTarget.index);
      });
    }
    setDeleteTarget(null);
  };

  const handleCancel = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/explore");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !params?.id || saving) return;
    if (totalCount === 0) {
      showToast("Post must have at least 1 photo.", "error");
      return;
    }

    setSaving(true);
    try {
      const uploadedNewUrls: string[] = [];
      for (const item of newPhotos) {
        const url = await uploadExplorePhoto(userId, item.file, "feed");
        uploadedNewUrls.push(url);
      }

      const finalUrls = [...existingUrls, ...uploadedNewUrls];

      const { error } = await createClient()
        .from("explore_posts")
        .update({
          image_url: finalUrls[0],
          image_urls: finalUrls,
          caption: caption.trim(),
          location_name: locationName.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", params.id)
        .eq("user_id", userId);

      if (error) {
        showToast(error.message, "error");
        return;
      }

      showToast("Post updated.", "success");
      router.push("/explore");
      router.refresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to update post.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const activeSlide = slides[activeIndex] ?? slides[0] ?? null;

  return (
    <AppShell fullBleed hideNav surface="white">
      <div className="mx-auto flex min-h-dvh w-full max-w-[402px] flex-col bg-[#FFFFFF] text-[#1C1C1E]">
        {/* Instagram-style 1:1 Edit Info Sticky Top Bar: Cancel | Edit info | Done */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#EFEFEF] bg-[#FFFFFF] px-4 pb-3 pt-[calc(env(safe-area-inset-top)+24px)]">
          <button
            type="button"
            onClick={handleCancel}
            className="min-w-[56px] text-left text-[15px] font-normal text-[#1C1C1E] transition-opacity hover:opacity-70"
          >
            Cancel
          </button>

          <h1 className="text-[16px] font-bold tracking-tight text-[#1C1C1E]">
            Edit info
          </h1>

          <button
            type="submit"
            form="edit-post-form"
            disabled={loading || saving || totalCount === 0 || !hasChanges}
            className="flex min-w-[56px] items-center justify-end gap-1.5 text-right text-[15px] font-bold text-[#37BD6B] transition-opacity hover:opacity-85 disabled:opacity-40"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <span>Done</span>
            )}
          </button>
        </header>

        {loading ? (
          <div className="animate-pulse">
            <div className="flex items-center gap-2.5 px-3.5 py-2.5">
              <div className="h-8 w-8 rounded-full bg-[#E7EAEE]" />
              <div className="space-y-1.5">
                <div className="h-3 w-24 rounded bg-[#E7EAEE]" />
                <div className="h-2.5 w-20 rounded bg-[#F3F5F7]" />
              </div>
            </div>
            <div className="aspect-square w-full bg-[#F3F5F7]" />
            <div className="space-y-2 px-4 py-4">
              <div className="h-3.5 w-3/4 rounded bg-[#E7EAEE]" />
              <div className="h-3.5 w-1/2 rounded bg-[#F3F5F7]" />
            </div>
          </div>
        ) : (
          <form
            id="edit-post-form"
            onSubmit={handleSave}
            className="flex flex-1 flex-col pb-[max(16px,calc(env(safe-area-inset-bottom)+6px))]"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handlePhotoChange}
              className="hidden"
            />

            {/* Author & Add Location Row (directly above photo like Instagram) */}
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                {authorAvatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={authorAvatarUrl}
                    alt={authorUsername}
                    className="h-8 w-8 shrink-0 rounded-full border border-[#E6EAEF] object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E6EAEF] bg-[#F3F5F7] text-[#37BD6B]">
                    <User className="h-4 w-4" />
                  </div>
                )}

                <div className="min-w-0">
                  <p className="truncate text-[13px] font-bold leading-tight text-[#1C1C1E]">
                    {authorUsername}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowLocationEditor((v) => !v)}
                    className={`mt-0.5 inline-flex max-w-full items-center gap-1 text-left text-[12px] leading-tight transition-opacity hover:opacity-75 ${
                      locationName.trim()
                        ? "font-medium text-[#768190]"
                        : "font-medium text-[#37BD6B]"
                    }`}
                  >
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      {locationName.trim() || "Add location..."}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Expandable Inline Location Editor */}
            {showLocationEditor && (
              <div className="space-y-2 border-y border-[#EFEFEF] bg-[#F8FAFC] px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-[#37BD6B]" />
                  <input
                    type="text"
                    autoFocus
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    placeholder="Enter location (e.g. Senopati, Jakarta)"
                    maxLength={80}
                    className="min-w-0 flex-1 bg-transparent text-[13px] text-[#1C1C1E] placeholder-[#929AA5] focus:outline-none"
                  />
                  {locationName && (
                    <button
                      type="button"
                      onClick={() => setLocationName("")}
                      aria-label="Clear location"
                      className="flex h-6 w-6 items-center justify-center rounded-full text-[#768190] hover:bg-[#E7EAEE]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowLocationEditor(false)}
                    className="rounded-full bg-[#37BD6B]/12 px-2.5 py-1 text-[11px] font-semibold text-[#37BD6B]"
                  >
                    Apply
                  </button>
                </div>

                {savedLocations.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {savedLocations.slice(0, 6).map((loc) => (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => setLocationName(loc.name)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          locationName === loc.name
                            ? "border-[#37BD6B] bg-[#37BD6B]/10 text-[#37BD6B]"
                            : "border-[#E6EAEF] bg-white text-[#768190] hover:border-[#37BD6B]/40"
                        }`}
                      >
                        {loc.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Edge-to-Edge Full-Width Photo / Carousel Preview (1:1 Instagram style) */}
            <div className="w-full bg-[#FFFFFF]">
              <div className="relative w-full bg-[#E7EAEE]">
                {/* Top-left Trash button on carousel slides (when >1 photo, like Instagram) */}
                {slides.length > 1 && activeSlide && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(activeSlide)}
                    aria-label={`Remove photo ${activeIndex + 1}`}
                    className="absolute left-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs transition-colors hover:bg-black/80"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}

                {/* Top-right Multi-Photo Counter */}
                {slides.length > 1 && (
                  <span className="pointer-events-none absolute right-3 top-3 z-10 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-white backdrop-blur-xs">
                    {activeIndex + 1}/{slides.length}
                  </span>
                )}

                {/* Swipeable Edge-to-Edge Slides */}
                <div
                  ref={scrollRef}
                  onScroll={handleCarouselScroll}
                  className="flex w-full snap-x snap-mandatory overflow-x-auto touch-pan-x no-scrollbar"
                >
                  {slides.map((slide, idx) => (
                    <div
                      key={slide.key}
                      className="w-full shrink-0 snap-center snap-always"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={slide.src}
                        alt={`Post photo ${idx + 1}`}
                        className="aspect-square max-h-[402px] w-full object-cover"
                      />
                    </div>
                  ))}
                </div>

                {/* Carousel Prev/Next Controls */}
                {slides.length > 1 && activeIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => scrollToSlide(activeIndex - 1)}
                    aria-label="Previous photo"
                    className="absolute left-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                )}
                {slides.length > 1 && activeIndex < slides.length - 1 && (
                  <button
                    type="button"
                    onClick={() => scrollToSlide(activeIndex + 1)}
                    aria-label="Next photo"
                    className="absolute right-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}

                {/* Compact Add Photo overlay pill */}
                {totalCount < MAX_PHOTOS && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-xs transition-colors hover:bg-black/80"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>Add photo</span>
                  </button>
                )}
              </div>

              {/* Centered Pagination Dots below carousel */}
              {slides.length > 1 && (
                <div className="flex items-center justify-center gap-1.5 pt-2.5">
                  {slides.map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 w-1.5 rounded-full transition-colors ${
                        idx === activeIndex ? "bg-[#37BD6B]" : "bg-[#D0D6DD]"
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Borderless Instagram-style Caption Editor Directly Under Photo */}
            <div className="border-b border-[#EFEFEF] px-4 py-3.5">
              <textarea
                rows={4}
                autoFocus
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={500}
                placeholder="Write a caption..."
                className="w-full resize-none bg-transparent text-[14px] leading-relaxed text-[#1C1C1E] placeholder-[#929AA5] focus:outline-none"
              />
              <p className="mt-1 text-right text-[11px] tabular-nums text-[#929AA5]">
                {caption.length}/500
              </p>
            </div>
          </form>
        )}

        {/* Instagram-style iOS Confirm Delete Photo Modal for Carousel Slides */}
        <ConfirmDeleteDialog
          open={Boolean(deleteTarget)}
          title="Delete Photo?"
          message="This photo will be removed from your post when you save your changes."
          cancelLabel="Cancel"
          confirmLabel="Delete"
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleConfirmRemoveSlide}
        />
      </div>
    </AppShell>
  );
}
