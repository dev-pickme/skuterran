"use client";

import React, { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Check, Loader2, Plus, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { getPostImages, uploadExplorePhoto } from "@/lib/explore-media";
import { useToast } from "@/components/ui/Toast";

interface NewPhotoItem {
  file: File;
  previewUrl: string;
}

const MAX_PHOTOS = 10;

export default function EditExplorePostPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [existingUrls, setExistingUrls] = useState<string[]>([]);
  const [newPhotos, setNewPhotos] = useState<NewPhotoItem[]>([]);
  const [caption, setCaption] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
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

        setExistingUrls(getPostImages(data));
        setCaption(data.caption || "");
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

  const totalCount = existingUrls.length + newPhotos.length;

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

    setNewPhotos((prev) => [
      ...prev,
      ...valid.map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
      })),
    ]);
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
      <div className="space-y-5 pb-28">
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
          <form id="edit-post-form" onSubmit={handleSave} className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handlePhotoChange}
              className="hidden"
            />

            <div className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory pb-1 no-scrollbar">
              {existingUrls.map((url, idx) => (
                <div
                  key={`existing-${url}-${idx}`}
                  className="relative h-72 w-[82%] shrink-0 snap-center overflow-hidden rounded-2xl border border-[#E0E5E9] bg-[#E7EAEE]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`Post photo ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setExistingUrls((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`Remove photo ${idx + 1}`}
                    className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}

              {newPhotos.map((item, idx) => (
                <div
                  key={`new-${item.previewUrl}-${idx}`}
                  className="relative h-72 w-[82%] shrink-0 snap-center overflow-hidden rounded-2xl border border-[#E0E5E9] bg-[#E7EAEE]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.previewUrl}
                    alt={`New photo ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setNewPhotos((prev) => {
                        const target = prev[idx];
                        if (target) URL.revokeObjectURL(target.previewUrl);
                        return prev.filter((_, i) => i !== idx);
                      })
                    }
                    aria-label="Remove photo"
                    className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}

              {totalCount < MAX_PHOTOS && (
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
        )}
      </div>

      {!loading && (
        <div className="page-gutter pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto flex w-full max-w-[402px] justify-center bg-gradient-to-b from-[#F3F5F700] to-[#F3F5F7] to-[34.135%] pb-[calc(env(safe-area-inset-bottom)+32px)] pt-8">
          <button
            type="submit"
            form="edit-post-form"
            disabled={saving || totalCount === 0}
            className="pointer-events-auto flex min-h-[48px] w-full max-w-[354px] items-center justify-center gap-2 rounded-2xl bg-[#37BD6B] text-sm font-bold text-white shadow-sm transition-opacity disabled:opacity-45"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            <span>{saving ? "Saving..." : "Save Changes"}</span>
          </button>
        </div>
      )}
    </AppShell>
  );
}
