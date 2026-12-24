"use client";

import React, { useState } from "react";
import { User, UserRound } from "lucide-react";

interface UserAvatarProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  iconClassName?: string;
  variant?: "user" | "round";
}

export function UserAvatar({
  src,
  alt,
  className = "h-10 w-10 rounded-full border border-[#E6EAEF] object-cover",
  fallbackClassName = "flex items-center justify-center rounded-full border border-[#E6EAEF] bg-[#F3F5F7] text-[#37BD6B]",
  iconClassName = "h-4 w-4",
  variant = "user",
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanSrc = typeof src === "string" ? src.trim() : "";
  const canRenderImg = Boolean(cleanSrc) && failedSrc !== cleanSrc;

  if (canRenderImg) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={cleanSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(cleanSrc)}
        className={className}
      />
    );
  }

  const Icon = variant === "round" ? UserRound : User;

  return (
    <div className={fallbackClassName} aria-hidden="true">
      <Icon className={iconClassName} />
    </div>
  );
}
