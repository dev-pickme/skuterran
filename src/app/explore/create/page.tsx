"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { uploadExplorePhoto } from "@/lib/explore-media";
import { useToast } from "@/components/ui/Toast";

export default function ExploreCreatePage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) {
      showToast("Please choose an image file from gallery.", "error");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      showToast("Please select a photo from gallery.", "error");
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

      const imageUrl = await uploadExplorePhoto(user.id, selectedFile, "feed");

      const { error } = await supabase.from("explore_posts").insert({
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
            onChange={handleFileChange}
            className="hidden"
          />

          {previewUrl ? (
            <div className="relative overflow-hidden rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Selected photo"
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
              <ImagePlus className="h-8 w-8" />
              <span className="text-sm font-bold text-[#1C1C1E]">
                Choose Photo from Gallery
              </span>
              <span className="text-xs text-[#768190]">
                Select an image to share on Explore
              </span>
            </button>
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
          disabled={!selectedFile || submitting}
          className="pointer-events-auto flex min-h-[48px] w-full max-w-[354px] items-center justify-center gap-2 rounded-2xl bg-[#37BD6B] text-sm font-bold text-white shadow-sm transition-opacity disabled:opacity-45"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{submitting ? "Sharing..." : "Share"}</span>
        </button>
      </div>
    </AppShell>
  );
}
