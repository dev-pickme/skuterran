"use client";

import React, { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PostPhotoCarouselProps {
  images: string[];
  alt: string;
  onDoubleClick?: () => void;
}

export function PostPhotoCarousel({
  images,
  alt,
  onDoubleClick,
}: PostPhotoCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  if (images.length === 0) return null;

  if (images.length === 1) {
    return (
      <div
        onDoubleClick={onDoubleClick}
        className="relative w-full bg-[#E7EAEE]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={images[0]}
          alt={alt}
          className="max-h-[440px] w-full object-cover"
        />
      </div>
    );
  }

  const scrollToSlide = (nextIdx: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(images.length - 1, nextIdx));
    el.scrollTo({
      left: clamped * el.clientWidth,
      behavior: "smooth",
    });
    setActiveIndex(clamped);
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeIndex && idx >= 0 && idx < images.length) {
      setActiveIndex(idx);
    }
  };

  return (
    <div onDoubleClick={onDoubleClick} className="w-full bg-[#FFFFFF]">
      <div className="relative w-full bg-[#E7EAEE]">
        {/* Counter Badge */}
        <span className="pointer-events-none absolute right-3 top-3 z-10 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-white backdrop-blur-xs">
          {activeIndex + 1}/{images.length}
        </span>

        {/* Swipeable Snap Carousel */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex w-full snap-x snap-mandatory overflow-x-auto touch-pan-x no-scrollbar"
        >
          {images.map((src, idx) => (
            <div
              key={`${src}-${idx}`}
              className="w-full shrink-0 snap-center snap-always"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={`${alt} (${idx + 1}/${images.length})`}
                className="h-[360px] max-h-[440px] w-full object-cover"
              />
            </div>
          ))}
        </div>

        {/* Prev / Next Arrows */}
        {activeIndex > 0 && (
          <button
            type="button"
            onClick={() => scrollToSlide(activeIndex - 1)}
            aria-label="Previous photo"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
        {activeIndex < images.length - 1 && (
          <button
            type="button"
            onClick={() => scrollToSlide(activeIndex + 1)}
            aria-label="Next photo"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Dots Centered Below Image (Instagram style) */}
      <div className="flex items-center justify-center gap-1.5 pt-2.5">
        {images.map((_, idx) => (
          <span
            key={idx}
            className={`h-1.5 w-1.5 rounded-full transition-colors ${
              idx === activeIndex ? "bg-[#37BD6B]" : "bg-[#D0D6DD]"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
