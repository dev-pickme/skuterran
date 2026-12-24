"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Plus, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { uploadExplorePhoto } from "@/lib/explore-media";
import { useToast } from "@/components/ui/Toast";

interface SelectedPhoto {
  file: File;
  previewUrl: string;
}

const MAX_PHOTOS = 10;

export default function ExploreCreatePage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [caption, setCaption] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef<SelectedPhoto[]>([]);
  photosRef.current = photos;

  useEffect(() => {
    return () => {
      photosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (incoming.length === 0) return;

    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      showToast(`Maximum ${MAX_PHOTOS} photos per post.`, "info");
      return;
    }

    const valid = incoming
      .filter((f) => !f.type || f.type.startsWith("image/"))
      .slice(0, remaining);

    if (valid.length === 0) {
      showToast("Please choose image files from gallery.", "error");
      return;
    }

    const mapped = valid.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setPhotos((prev) => [...prev, ...mapped].slice(0, MAX_PHOTOS));
  };

  const handleRemovePhoto = (idx: number) => {
    setPhotos((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (photos.length === 0) {
      showToast("Please select at least 1 photo from gallery.", "error");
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
      for (const item of photos) {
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
    <AppShell hideNav>
      <div className="space-y-5 pb-28">
        <PageHeader
          backHref="/explore"
          backLabel="Back to Explore"
          title="New Post"
        />

        <form id="explore-post-form" onSubmit={handleSubmit} className="space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />

          {photos.length === 0 ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-64 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#D0D6DD] bg-[#FAFAFA] text-[#768190] transition-colors hover:border-[#37BD6B] hover:text-[#37BD6B]"
            >
              <ImagePlus className="h-8 w-8" />
              <span className="text-sm font-bold text-[#1C1C1E]">
                Choose Photos from Gallery
              </span>
              <span className="text-xs text-[#768190]">
                Select 1 or more photos to share on Explore
              </span>
            </button>
          ) : (
            <div className="space-y-2.5">
              {/* Horizontal Swipe Preview */}
              <div className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory pb-1 no-scrollbar">
                {photos.map((photo, idx) => (
                  <div
                    key={`${photo.previewUrl}-${idx}`}
                    className="relative h-72 w-[82%] shrink-0 snap-center overflow-hidden rounded-2xl border border-[#E0E5E9] bg-[#E7EAEE]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.previewUrl}
                      alt={`Selected photo ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      {idx + 1}/{photos.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(idx)}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}

                {photos.length < MAX_PHOTOS && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-72 w-32 shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#D0D6DD] bg-[#FAFAFA] text-[#768190] transition-colors hover:border-[#37BD6B] hover:text-[#37BD6B]"
                  >
                    <Plus className="h-6 w-6" />
                    <span className="text-xs font-bold">Add Photo</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#768190]">
                {photos.length}/{MAX_PHOTOS} photos selected • Swipe to preview
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#768190]">
              Caption
            </label>
            <textarea
              rows={4}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={500}
              placeholder="Write a caption..."
              className="w-full rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3 text-sm text-[#1C1C1E] placeholder-[#768190] focus:border-[#37BD6B] focus:outline-none"
            />
          </div>
        </form>
      </div>

      <div className="page-gutter pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto flex w-full max-w-[402px] justify-center bg-gradient-to-b from-[#F3F5F700] to-[#F3F5F7] to-[34.135%] pb-[calc(env(safe-area-inset-bottom)+32px)] pt-8">
        <button
          type="submit"
          form="explore-post-form"
          disabled={photos.length === 0 || submitting}
          className="pointer-events-auto flex min-h-[48px] w-full max-w-[354px] items-center justify-center gap-2 rounded-2xl bg-[#37BD6B] text-sm font-bold text-white shadow-sm transition-opacity disabled:opacity-45"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{submitting ? "Sharing..." : "Share"}</span>
        </button>
      </div>
    </AppShell>
  );
}
