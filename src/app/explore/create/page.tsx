"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, Loader2, MapPin, Sparkles, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { uploadExplorePhoto } from "@/lib/explore-media";
import { useToast } from "@/components/ui/Toast";

export default function ExploreCreatePage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [postKind, setPostKind] = useState<"feed" | "story">("feed");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [locationName, setLocationName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("type") === "story") {
      setPostKind("story");
    }
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) {
      showToast("Phase 1 only supports photo uploads.", "error");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    e.target.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      showToast("Please select a photo first.", "error");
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

      const imageUrl = await uploadExplorePhoto(user.id, selectedFile, postKind);

      if (postKind === "feed") {
        const { error } = await supabase.from("explore_posts").insert({
          user_id: user.id,
          username,
          avatar_url: avatarUrl,
          image_url: imageUrl,
          caption: caption.trim(),
          location_name: locationName.trim() || null,
        });
        if (error) {
          showToast(error.message, "error");
          return;
        }
        showToast("Posted to Explore feed!", "success");
      } else {
        const { error } = await supabase.from("explore_stories").insert({
          user_id: user.id,
          username,
          avatar_url: avatarUrl,
          image_url: imageUrl,
          caption: caption.trim(),
        });
        if (error) {
          showToast(error.message, "error");
          return;
        }
        showToast("Story published!", "success");
      }

      router.push("/explore");
      router.refresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to publish.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell hideNav>
      <div className="space-y-5 pb-24">
        <PageHeader
          backHref="/explore"
          backLabel="Back to Explore"
          title={postKind === "story" ? "New Story" : "New Post"}
        />

        {/* Feed vs Story Switcher */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-1.5">
          <button
            type="button"
            onClick={() => setPostKind("feed")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-colors ${
              postKind === "feed"
                ? "bg-[#37BD6B] text-white"
                : "text-[#768190] hover:text-[#1C1C1E]"
            }`}
          >
            <ImagePlus className="h-4 w-4" />
            <span>Feed Post</span>
          </button>
          <button
            type="button"
            onClick={() => setPostKind("story")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-colors ${
              postKind === "story"
                ? "bg-[#37BD6B] text-white"
                : "text-[#768190] hover:text-[#1C1C1E]"
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>Story (24h)</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Phase 1: Photos Only */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {previewUrl ? (
            <div className="relative overflow-hidden rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Upload preview"
                className="max-h-96 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  if (previewUrl) URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                  setSelectedFile(null);
                }}
                aria-label="Remove photo"
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/65 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-64 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#D0D6DD] bg-[#FAFAFA] text-[#768190] transition-colors hover:border-[#37BD6B] hover:text-[#37BD6B]"
            >
              <Camera className="h-8 w-8" />
              <span className="text-sm font-bold text-[#1C1C1E]">
                Choose a Photo
              </span>
              <span className="text-xs text-[#768190]">
                Phase 1 supports photo uploads only
              </span>
            </button>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#768190]">
              Caption
            </label>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={500}
              placeholder={
                postKind === "story"
                  ? "Add a short note to your story (optional)..."
                  : "Write a caption about your ride..."
              }
              className="w-full rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3 text-sm text-[#1C1C1E] placeholder-[#768190] focus:border-[#37BD6B] focus:outline-none"
            />
          </div>

          {postKind === "feed" && (
            <div className="space-y-1.5">
              <label className="flex items-center gap-1 text-xs font-medium text-[#768190]">
                <MapPin className="h-3.5 w-3.5 text-[#37BD6B]" />
                <span>Location (optional)</span>
              </label>
              <input
                type="text"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                maxLength={80}
                placeholder="e.g. Senopati, South Jakarta"
                className="h-11 w-full rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] px-3 text-sm text-[#1C1C1E] placeholder-[#768190] focus:border-[#37BD6B] focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={!selectedFile || submitting}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#37BD6B] text-sm font-bold text-white transition-opacity disabled:opacity-45"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {submitting
                ? "Publishing..."
                : postKind === "story"
                  ? "Share to Story"
                  : "Share to Feed"}
            </span>
          </button>
        </form>
      </div>
    </AppShell>
  );
}
