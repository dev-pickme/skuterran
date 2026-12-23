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
    <div className="page-header-surface bg-white flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <Link
          href={backHref}
          aria-label={backLabel}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#1C1C1E] transition-colors hover:bg-[#FAFAFA] hover:text-[#37BD6B]"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="page-title tracking-tight text-[#1C1C1E]">
            {title}
          </h1>
          {subtitle && (
            <p className="page-support-copy text-[#768190]">{subtitle}</p>
          )}
        </div>
      </div>
      {right && <div className="flex h-11 shrink-0 items-center">{right}</div>}
    </div>
  );
}
