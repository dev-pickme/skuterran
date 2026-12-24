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
    <header className="page-header-surface bg-white flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Link
          href={backHref}
          aria-label={backLabel}
          className="inline-flex h-10 w-10 -ml-2 shrink-0 items-center justify-center rounded-xl text-[#1C1C1E] transition-colors hover:bg-[#F3F5F7] hover:text-[#37BD6B]"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="page-title truncate tracking-tight text-[#1C1C1E]">
            {title}
          </h1>
          {subtitle && (
            <p className="page-support-copy truncate text-[#768190]">{subtitle}</p>
          )}
        </div>
      </div>
      {right && <div className="flex h-10 shrink-0 items-center">{right}</div>}
    </header>
  );
}
