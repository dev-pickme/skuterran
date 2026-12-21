import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

interface PageHeaderProps {
  backHref: string;
  backLabel: string;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}

export function PageHeader({
  backHref,
  backLabel,
  title,
  subtitle,
  right,
}: PageHeaderProps) {
  return (
    <div className="page-gutter-bleed sticky -top-[env(safe-area-inset-top)] z-30 -mt-[env(safe-area-inset-top)] flex min-h-[calc(48px+env(safe-area-inset-top))] items-end justify-between gap-3 bg-[#0B0D10]/95 pb-1.5 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="flex items-center gap-3 min-w-0">
        <Link
          href={backHref}
          aria-label={backLabel}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#F5F7FA] transition-colors hover:bg-[#14181E] hover:text-[#B6FF29]"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="page-title tracking-tight text-[#F5F7FA]">
            {title}
          </h1>
          {subtitle && (
            <p className="page-support-copy text-[#929AA5]">{subtitle}</p>
          )}
        </div>
      </div>
      {right && <div className="flex h-11 shrink-0 items-center">{right}</div>}
    </div>
  );
}
