import React from "react";
import { AppShell } from "@/components/layout/AppShell";

export type SkeletonVariant = "dashboard" | "list" | "form" | "map";

export function PageSkeleton({
  variant = "dashboard",
  hideMobileNav = false,
  hideNav = false,
}: {
  variant?: SkeletonVariant;
  hideMobileNav?: boolean;
  hideNav?: boolean;
}) {
  if (variant === "map") {
    return (
      <AppShell fullBleed hideNav={hideNav} hideMobileNav={hideMobileNav}>
        <div className="relative h-dvh w-full overflow-hidden bg-[#F3F5F7]">
          <div className="h-full w-full animate-pulse bg-[#FAFAFA]/60" />
          <div className="page-gutter absolute inset-x-0 top-0 pt-[calc(env(safe-area-inset-top)+2rem)]">
            <div className="h-7 w-28 animate-pulse rounded-full bg-[#E7EAEE]" />
          </div>
          <div className="page-gutter absolute inset-x-0 bottom-[calc(max(14px,env(safe-area-inset-bottom))+5.5rem)]">
            <div className="mx-auto h-36 w-full max-w-lg animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]" />
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell hideMobileNav={hideMobileNav}>
      <div className="page-section-stack">
        {/* Header skeleton */}
        <div className="flex items-center justify-between gap-3">
          <div className="h-7 w-36 animate-pulse rounded-xl bg-[#FAFAFA]" />
          <div className="h-9 w-9 animate-pulse rounded-xl bg-[#FAFAFA]" />
        </div>

        {variant === "dashboard" && (
          <>
            <div className="h-24 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]" />
            <div className="grid grid-cols-2 gap-2.5 grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]"
                />
              ))}
            </div>
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]"
                />
              ))}
            </div>
          </>
        )}

        {variant === "list" && (
          <>
            <div className="flex gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-8 w-16 animate-pulse rounded-full bg-[#FAFAFA]"
                />
              ))}
            </div>
            <div className="space-y-2.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]"
                />
              ))}
            </div>
          </>
        )}

        {variant === "form" && (
          <div className="space-y-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <div
                key={i}
                className="h-48 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]"
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
