"use client";

import React, { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Camera, Check, Loader2, MapPin } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { uploadExplorePhoto } from "@/lib/explore-media";
import { useToast } from "@/components/ui/Toast";

export default function EditExplorePostPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string>("");
  const [newFile, setNewFile] = useState<File | null>(null);
  const [newPreviewUrl, setNewPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [locationName, setLocationName] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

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

        setImageUrl(data.image_url);
        setCaption(data.caption || "");
        setLocationName(data.location_name || "");
      } finally {
        setLoading(false);
      }
    };
    void loadPost();
  }, [params?.id, router, showToast]);

  useEffect(() => {
    return () => {
      if (newPreviewUrl) URL.revokeObjectURL(newPreviewUrl);
    };
  }, [newPreviewUrl]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) {
      showToast("Phase 1 only supports photo uploads.", "error");
      return;
    }
    if (newPreviewUrl) URL.revokeObjectURL(newPreviewUrl);
    setNewFile(file);
    setNewPreviewUrl(URL.createObjectURL(file));
    e.target.value = "";
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !params?.id || saving) return;

    setSaving(true);
    try {
      let nextImageUrl = imageUrl;
      if (newFile) {
        nextImageUrl = await uploadExplorePhoto(userId, newFile, "feed");
      }

      const { error } = await createClient()
        .from("explore_posts")
        .update({
          image_url: nextImageUrl,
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

  return (
    <AppShell hideNav>
      <div className="space-y-5 pb-20">
        <PageHeader
          backHref="/explore"
          backLabel="Back to Explore"
          title="Edit Post"
        />

        {loading ? (
          <div className="space-y-4">
            <div className="h-64 animate-pulse rounded-2xl bg-[#FAFAFA]" />
            <div className="h-24 animate-pulse rounded-2xl bg-[#FAFAFA]" />
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />

            <div className="relative overflow-hidden rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={newPreviewUrl || imageUrl}
                alt="Post photo"
                className="max-h-96 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-xl bg-black/70 px-3 py-2 text-xs font-semibold text-white"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Change Photo</span>
              </button>
            </div>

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

            <button
              type="submit"
              disabled={saving}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#37BD6B] text-sm font-bold text-white transition-opacity disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              <span>{saving ? "Saving..." : "Save Changes"}</span>
            </button>
          </form>
        )}
      </div>
    </AppShell>
  );
}
