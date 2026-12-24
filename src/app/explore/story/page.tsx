"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  ChevronRight,
  ImagePlus,
  Loader2,
  Maximize2,
  RefreshCw,
  Type,
  User,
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
  const [fitContain, setFitContain] = useState(true);
  const [showTextOverlayInput, setShowTextOverlayInput] = useState(false);
  const [caption, setCaption] = useState("");
  const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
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
  }, []);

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
          "Camera access unavailable. Use Camera or Gallery below."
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
        setFitContain(false);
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
    setFitContain(true);
  };

  const handlePublishStory = async () => {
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

      showToast("Added to Your Story!", "success");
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
      <div className="relative flex h-dvh w-full justify-center bg-[#000000]">
        <div className="relative flex h-full w-full max-w-[402px] flex-col overflow-hidden bg-[#000000]">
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

          {/* Rounded 9:16 Instagram Story Canvas */}
          <div className="relative flex-1 overflow-hidden rounded-[22px] bg-[#121214]">
            {/* Top Bar Overlay */}
            <div className="absolute inset-x-3 top-[calc(env(safe-area-inset-top)+24px)] z-30 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  if (capturedFile) {
                    if (previewUrl) URL.revokeObjectURL(previewUrl);
                    setCapturedFile(null);
                    setPreviewUrl(null);
                    setShowTextOverlayInput(false);
                    setCaption("");
                  } else {
                    router.push("/explore");
                  }
                }}
                aria-label={capturedFile ? "Discard story" : "Close camera"}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm"
              >
                <X className="h-5 w-5" />
              </button>

              {!capturedFile ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((m) =>
                        m === "environment" ? "user" : "environment"
                      )
                    }
                    aria-label="Switch camera"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTextOverlayInput((v) => !v)}
                    aria-label="Add text caption"
                    className={`flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-sm transition-colors ${
                      showTextOverlayInput || caption.trim()
                        ? "bg-white text-[#1C1C1E]"
                        : "bg-black/50 text-white"
                    }`}
                  >
                    <Type className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitContain((v) => !v)}
                    aria-label="Toggle fill or fit frame"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Camera Viewfinder OR Captured Preview */}
            <div className="relative flex h-full w-full items-center justify-center bg-[#0B0D10]">
              {previewUrl ? (
                <>
                  {/* Ambient blurred background for non-9:16 photos (signature Instagram Story fill) */}
                  {fitContain && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewUrl}
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-55 blur-2xl"
                    />
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Story preview"
                    onClick={() => setShowTextOverlayInput(true)}
                    className={`relative z-10 h-full w-full ${
                      fitContain ? "object-contain" : "object-cover"
                    }`}
                  />

                  {/* On-canvas Instagram Story Text Badge */}
                  {(showTextOverlayInput || caption.trim()) && (
                    <div className="absolute inset-x-5 bottom-12 z-20 flex justify-center">
                      {showTextOverlayInput ? (
                        <input
                          type="text"
                          autoFocus
                          value={caption}
                          onChange={(e) => setCaption(e.target.value)}
                          onBlur={() => setShowTextOverlayInput(false)}
                          placeholder="Add a caption..."
                          maxLength={240}
                          className="w-full max-w-[320px] rounded-2xl bg-black/70 px-4 py-2.5 text-center text-sm font-medium text-white placeholder-white/60 backdrop-blur-md focus:outline-none focus:ring-2 focus:ring-white/40"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowTextOverlayInput(true)}
                          className="max-w-[320px] rounded-2xl bg-black/65 px-4 py-2 text-center text-sm font-medium text-white backdrop-blur-sm"
                        >
                          {caption}
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : cameraError ? (
                <div className="px-6 text-center space-y-4">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/10">
                    <Camera className="h-7 w-7 text-[#37BD6B]" />
                  </div>
                  <p className="text-xs leading-relaxed text-white/80">
                    {cameraError}
                  </p>
                  <div className="flex justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => nativeCameraInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#37BD6B] px-4 py-2.5 text-xs font-bold text-white"
                    >
                      <Camera className="h-4 w-4" />
                      <span>Open Camera</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white"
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

            {/* Bottom Capture Controls inside camera stage */}
            {!capturedFile && (
              <div className="absolute inset-x-0 bottom-0 z-30 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/35 to-transparent px-6 pt-10 pb-5">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  aria-label="Choose from gallery"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white/85 bg-black/40 text-white backdrop-blur-sm"
                >
                  <ImagePlus className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={handleCaptureFrame}
                  aria-label="Take photo"
                  className="flex h-[74px] w-[74px] items-center justify-center rounded-full border-[4px] border-white p-1 transition-transform active:scale-95"
                >
                  <span className="h-full w-full rounded-full bg-white" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((m) =>
                      m === "environment" ? "user" : "environment"
                    )
                  }
                  aria-label="Flip camera"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm"
                >
                  <RefreshCw className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>

          {/* Bottom Bar: Camera Mode Switcher OR Instagram "Your story" Footer */}
          {!capturedFile ? (
            <div className="flex items-center justify-center bg-[#000000] px-4 py-3 pb-[max(14px,calc(env(safe-area-inset-bottom)+4px))]">
              <div className="inline-flex items-center gap-1 rounded-full bg-[#1C1C1E] p-1 text-[11px] font-bold tracking-wider">
                <Link
                  href="/explore/create?type=feed"
                  className="rounded-full px-3.5 py-1.5 text-white/55 transition-colors hover:text-white"
                >
                  POST
                </Link>
                <span className="rounded-full bg-white/12 px-3.5 py-1.5 text-white">
                  STORY
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 bg-[#000000] px-4 py-3 pb-[max(14px,calc(env(safe-area-inset-bottom)+4px))]">
              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublishStory()}
                className="flex h-11 flex-1 items-center gap-2.5 rounded-full bg-[#1C1C1E] px-3 text-left transition-colors hover:bg-[#262629] disabled:opacity-50"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/40 bg-[#2C2C2E]">
                  {myAvatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={myAvatarUrl}
                      alt="Your avatar"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-3.5 w-3.5 text-[#37BD6B]" />
                  )}
                </span>
                <span className="text-xs font-bold text-white">
                  Your story
                </span>
              </button>

              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublishStory()}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#37BD6B] px-5 text-xs font-bold text-white transition-opacity disabled:opacity-50"
              >
                {publishing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Posting...</span>
                  </>
                ) : (
                  <>
                    <span>Share</span>
                    <ChevronRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
