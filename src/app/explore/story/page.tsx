"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  ImagePlus,
  Loader2,
  RefreshCw,
  Send,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { uploadExplorePhoto } from "@/lib/explore-media";
import { useToast } from "@/components/ui/Toast";

export default function ExploreStoryCameraPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [publishing, setPublishing] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user") => {
      stopStream();
      setCameraError(null);
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError("Camera preview is unavailable in this browser.");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch {
        setCameraError(
          "Camera access denied or unavailable. Use Camera or Gallery below."
        );
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!capturedFile) {
      void startCamera(facingMode);
    } else {
      stopStream();
    }
    return () => {
      stopStream();
    };
  }, [capturedFile, facingMode, startCamera, stopStream]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !cameraReady) {
      nativeCameraInputRef.current?.click();
      return;
    }
    const w = video.videoWidth || 1080;
    const h = video.videoHeight || 1920;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `story-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setCapturedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
      },
      "image/jpeg",
      0.92
    );
  };

  const handleSelectPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) {
      showToast("Phase 1 only supports photo stories.", "error");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setCapturedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capturedFile || publishing) return;
    if (!isSupabaseConfigured()) {
      showToast("Supabase is not configured.", "error");
      return;
    }

    setPublishing(true);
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

      const imageUrl = await uploadExplorePhoto(user.id, capturedFile, "story");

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

      showToast("Story posted!", "success");
      router.push("/explore");
      router.refresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to post story.",
        "error"
      );
    } finally {
      setPublishing(false);
    }
  };

  return (
    <AppShell fullBleed hideNav>
      <div className="relative flex h-dvh w-full justify-center bg-black">
        <div className="relative flex h-full w-full max-w-[402px] flex-col overflow-hidden bg-[#0B0D10]">
          {/* Hidden File Inputs */}
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handleSelectPhoto}
            className="hidden"
          />
          <input
            ref={nativeCameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleSelectPhoto}
            className="hidden"
          />

          {/* Top Bar */}
          <div className="absolute inset-x-3 top-[calc(env(safe-area-inset-top)+24px)] z-30 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                if (capturedFile) {
                  if (previewUrl) URL.revokeObjectURL(previewUrl);
                  setCapturedFile(null);
                  setPreviewUrl(null);
                } else {
                  router.push("/explore");
                }
              }}
              aria-label={capturedFile ? "Retake photo" : "Close camera"}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs"
            >
              <X className="h-5 w-5" />
            </button>

            <span className="rounded-full bg-black/55 px-3 py-1 text-xs font-bold text-white backdrop-blur-xs">
              Story Camera
            </span>

            {!capturedFile ? (
              <button
                type="button"
                onClick={() =>
                  setFacingMode((m) =>
                    m === "environment" ? "user" : "environment"
                  )
                }
                aria-label="Switch camera"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            ) : (
              <div className="h-10 w-10" aria-hidden="true" />
            )}
          </div>

          {/* Camera Viewfinder OR Captured Preview */}
          <div className="relative flex flex-1 items-center justify-center bg-black">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Story preview"
                className="max-h-full w-full object-contain"
              />
            ) : cameraError ? (
              <div className="px-6 text-center space-y-4">
                <Camera className="mx-auto h-10 w-10 text-[#B6FF29]" />
                <p className="text-xs leading-relaxed text-white/80">
                  {cameraError}
                </p>
                <div className="flex justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => nativeCameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#37BD6B] px-4 py-2.5 text-xs font-bold text-white"
                  >
                    <Camera className="h-4 w-4" />
                    <span>Open Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span>Gallery</span>
                  </button>
                </div>
              </div>
            ) : (
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`h-full w-full object-cover ${
                  facingMode === "user" ? "-scale-x-100" : ""
                }`}
              />
            )}
          </div>

          {/* Bottom Controls */}
          {!capturedFile ? (
            <div className="z-30 flex items-center justify-between bg-gradient-to-t from-black via-black/80 to-transparent px-6 pt-6 pb-[calc(env(safe-area-inset-bottom)+28px)]">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                aria-label="Choose from gallery"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-white"
              >
                <ImagePlus className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={handleCaptureFrame}
                aria-label="Take photo"
                className="flex h-18 w-18 items-center justify-center rounded-full border-4 border-white p-1 transition-transform active:scale-95"
              >
                <span className="h-full w-full rounded-full bg-[#B6FF29]" />
              </button>

              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                aria-label="Device camera"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-white"
              >
                <Camera className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <form
              onSubmit={handlePublishStory}
              className="z-30 flex items-center gap-2 bg-gradient-to-t from-black via-black/90 to-transparent px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+24px)]"
            >
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Add a caption (optional)..."
                maxLength={240}
                className="h-11 flex-1 rounded-full border border-white/25 bg-white/10 px-4 text-xs text-white placeholder-white/60 focus:border-[#B6FF29] focus:outline-none"
              />
              <button
                type="submit"
                disabled={publishing}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#37BD6B] px-4 text-xs font-bold text-white disabled:opacity-50"
              >
                {publishing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>{publishing ? "Posting..." : "Post Story"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </AppShell>
  );
}
