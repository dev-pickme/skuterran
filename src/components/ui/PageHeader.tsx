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
    <div className="sticky top-[calc(env(safe-area-inset-top)+0.25rem)] md:top-[4.25rem] z-30 -mx-3.5 px-3.5 sm:-mx-6 sm:px-6 py-2 bg-[#0B0D10]/90 backdrop-blur-md flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <Link
          href={backHref}
          aria-label={backLabel}
          className="inline-flex h-9 w-7 shrink-0 items-center justify-start text-[#F5F7FA] transition-colors hover:text-[#B8F36B]"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight text-[#F5F7FA] sm:text-2xl">
            {title}
          </h1>
          {subtitle && (
            <p className="truncate text-xs text-[#929AA5]">{subtitle}</p>
          )}
        </div>
      </div>
      {right}
    </div>
  );
}
