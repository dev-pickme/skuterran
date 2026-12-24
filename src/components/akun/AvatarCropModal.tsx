"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Loader2, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

const CROP_VIEW_SIZE = 280;
const OUTPUT_SIZE = 800;
const MAX_COMPRESSED_BYTES = 1024 * 1024; // 1 MB target (strictly within 1MB-5MB max)

interface AvatarCropModalProps {
  file: File;
  isEn: boolean;
  onCancel: () => void;
  onConfirm: (result: { blob: Blob; dataUrl: string }) => Promise<void> | void;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

async function compressCroppedCanvas(
  sourceCanvas: HTMLCanvasElement
): Promise<{ blob: Blob; dataUrl: string }> {
  const qualities = [0.9, 0.82, 0.72, 0.62, 0.5, 0.4];
  let workingCanvas = sourceCanvas;

  for (let pass = 0; pass < 2; pass++) {
    for (const q of qualities) {
      const blob = await canvasToBlob(workingCanvas, "image/jpeg", q);
      if (blob && blob.size <= MAX_COMPRESSED_BYTES) {
        const dataUrl = workingCanvas.toDataURL("image/jpeg", q);
        return { blob, dataUrl };
      }
    }

    // Second pass: downscale to 512x512 if still above 1 MB
    const smaller = document.createElement("canvas");
    smaller.width = 512;
    smaller.height = 512;
    const sCtx = smaller.getContext("2d");
    if (sCtx) {
      sCtx.drawImage(workingCanvas, 0, 0, 512, 512);
      workingCanvas = smaller;
    }
  }

  const finalBlob = await canvasToBlob(workingCanvas, "image/jpeg", 0.4);
  if (!finalBlob) {
    throw new Error("Failed to compress image");
  }
  return {
    blob: finalBlob,
    dataUrl: workingCanvas.toDataURL("image/jpeg", 0.4),
  };
}

export function AvatarCropModal({
  file,
  isEn,
  onCancel,
  onConfirm,
}: AvatarCropModalProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(
    null
  );
  const [loadError, setLoadError] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [submitting, setSubmitting] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setLoadError(false);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const baseScale = naturalSize
    ? Math.max(CROP_VIEW_SIZE / naturalSize.w, CROP_VIEW_SIZE / naturalSize.h)
    : 1;
  const scale = baseScale * zoom;
  const dispW = naturalSize ? naturalSize.w * scale : CROP_VIEW_SIZE;
  const dispH = naturalSize ? naturalSize.h * scale : CROP_VIEW_SIZE;
  const maxOffsetX = Math.max(0, (dispW - CROP_VIEW_SIZE) / 2);
  const maxOffsetY = Math.max(0, (dispH - CROP_VIEW_SIZE) / 2);

  const clampedOffset = {
    x: clamp(offset.x, -maxOffsetX, maxOffsetX),
    y: clamp(offset.y, -maxOffsetY, maxOffsetY),
  };

  const handleZoomChange = (nextZoom: number) => {
    const z = clamp(nextZoom, 1, 3);
    setZoom(z);
    if (naturalSize) {
      const nextScale = baseScale * z;
      const nextMaxX = Math.max(
        0,
        (naturalSize.w * nextScale - CROP_VIEW_SIZE) / 2
      );
      const nextMaxY = Math.max(
        0,
        (naturalSize.h * nextScale - CROP_VIEW_SIZE) / 2
      );
      setOffset((prev) => ({
        x: clamp(prev.x, -nextMaxX, nextMaxX),
        y: clamp(prev.y, -nextMaxY, nextMaxY),
      }));
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize || submitting) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: clampedOffset.x,
      origY: clampedOffset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setOffset({
      x: clamp(drag.origX + dx, -maxOffsetX, maxOffsetX),
      y: clamp(drag.origY + dy, -maxOffsetY, maxOffsetY),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const handleSave = async () => {
    if (!imgRef.current || !naturalSize || submitting) return;
    setSubmitting(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Canvas context unavailable");
      }

      const cropLeftDisp = (dispW - CROP_VIEW_SIZE) / 2 - clampedOffset.x;
      const cropTopDisp = (dispH - CROP_VIEW_SIZE) / 2 - clampedOffset.y;
      const sx = cropLeftDisp / scale;
      const sy = cropTopDisp / scale;
      const sSize = CROP_VIEW_SIZE / scale;

      ctx.fillStyle = "#0B0D10";
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      ctx.drawImage(
        imgRef.current,
        sx,
        sy,
        sSize,
        sSize,
        0,
        0,
        OUTPUT_SIZE,
        OUTPUT_SIZE
      );

      const compressed = await compressCroppedCanvas(canvas);
      await onConfirm(compressed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-gutter fixed inset-0 z-[1300] flex items-center justify-center bg-black/40 py-4 backdrop-blur-[6px]">
      <div className="w-full max-w-[354px] space-y-4 rounded-[22px] border border-[#E6EAEF] bg-[#FEFFFF] p-5 shadow-[0_20px_50px_rgba(28,28,30,0.16)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#1C1C1E]">
              {isEn ? "Crop Profile Photo" : "Sesuaikan Foto Profil"}
            </h3>
            <p className="text-xs text-[#768190]">
              {isEn
                ? "Drag to reposition and zoom to crop"
                : "Geser & perbesar foto sesuai keinginan"}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#768190] hover:bg-[#E7EAEE] hover:text-[#1C1C1E] disabled:opacity-50"
            aria-label={isEn ? "Cancel" : "Batal"}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Crop Viewport */}
        <div className="flex flex-col items-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: CROP_VIEW_SIZE, height: CROP_VIEW_SIZE }}
            className="relative flex items-center justify-center overflow-hidden rounded-2xl border border-[#E0E5E9] bg-[#F3F5F7] touch-none select-none cursor-grab active:cursor-grabbing"
          >
            {loadError ? (
              <p className="px-4 text-center text-xs text-[#F06464]">
                {isEn
                  ? "Unsupported image format. Please choose JPG or PNG."
                  : "Format gambar tidak didukung. Pilih JPG atau PNG."}
              </p>
            ) : (
              imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  ref={imgRef}
                  src={imageUrl}
                  alt={isEn ? "Avatar preview" : "Pratinjau foto"}
                  draggable={false}
                  onLoad={(e) => {
                    const target = e.currentTarget;
                    setNaturalSize({
                      w: target.naturalWidth,
                      h: target.naturalHeight,
                    });
                  }}
                  onError={() => setLoadError(true)}
                  style={{
                    width: dispW,
                    height: dispH,
                    transform: `translate(${clampedOffset.x}px, ${clampedOffset.y}px)`,
                  }}
                  className="pointer-events-none max-w-none max-h-none select-none"
                />
              )
            )}

            {/* Circular Crop Guide Overlay */}
            {!loadError && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-2xl"
                style={{
                  boxShadow: "0 0 0 9999px rgba(11, 13, 16, 0.55)",
                }}
              >
                <div className="h-full w-full rounded-full border-2 border-[#37BD6B]/85 shadow-[0_0_0_9999px_rgba(11,13,16,0.55)]" />
              </div>
            )}
          </div>
        </div>

        {/* Zoom Controls */}
        {!loadError && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.2)}
              disabled={zoom <= 1 || submitting}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] text-[#1C1C1E] hover:border-[#37BD6B] disabled:opacity-40"
              aria-label={isEn ? "Zoom out" : "Perkecil"}
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
              disabled={submitting}
              className="h-1.5 flex-1 cursor-pointer accent-[#37BD6B]"
              aria-label={isEn ? "Zoom" : "Perbesar"}
            />
            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.2)}
              disabled={zoom >= 3 || submitting}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] text-[#1C1C1E] hover:border-[#37BD6B] disabled:opacity-40"
              aria-label={isEn ? "Zoom in" : "Perbesar"}
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              disabled={submitting}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] text-[#768190] hover:border-[#37BD6B] hover:text-[#1C1C1E] disabled:opacity-40"
              title={isEn ? "Reset crop" : "Reset"}
              aria-label={isEn ? "Reset crop" : "Reset"}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Info + Actions */}
        <p className="text-center text-xs text-[#768190]">
          {isEn
            ? "Automatically compressed to max 1 MB (JPEG)"
            : "Otomatis dikompres maksimal 1 MB (JPEG)"}
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="min-h-[42px] rounded-xl border border-[#E0E5E9] bg-[#E7EAEE] text-xs font-semibold text-[#1C1C1E] hover:bg-[#E7EAEE] disabled:opacity-50"
          >
            {isEn ? "Cancel" : "Batal"}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={submitting || loadError || !naturalSize}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#37BD6B] text-xs font-bold text-white hover:bg-[#37BD6B] disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            <span>{isEn ? "Save Photo" : "Simpan Foto"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
