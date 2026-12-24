"use client";

import React from "react";

export interface SegmentedTabItem<T extends string> {
  id: T;
  label: string;
  badge?: number | string;
  icon?: React.ReactNode;
}

interface SegmentedTabsProps<T extends string> {
  items: ReadonlyArray<SegmentedTabItem<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  variant?: "surface" | "inset";
  className?: string;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  variant = "surface",
  className = "",
}: SegmentedTabsProps<T>) {
  const colsClass =
    items.length === 2
      ? "grid-cols-2"
      : items.length === 3
        ? "grid-cols-3"
        : "grid-cols-4";

  const isInset = variant === "inset";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`grid w-full ${colsClass} gap-1 ${
        isInset
          ? "rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] p-1"
          : "rounded-2xl border border-[#E6EAEF] bg-white p-1.5 shadow-[0_2px_8px_rgba(28,28,30,0.03)]"
      } ${className}`}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`flex items-center justify-center gap-1.5 font-bold transition-all ${
              isInset
                ? "h-8 rounded-lg px-2 text-[11px]"
                : "min-h-[38px] rounded-xl px-2.5 text-xs"
            } ${
              active
                ? isInset
                  ? "bg-white text-[#1C1C1E] shadow-[0_1px_4px_rgba(28,28,30,0.08)]"
                  : "bg-[#37BD6B] text-white shadow-[0_2px_8px_rgba(55,189,107,0.28)]"
                : "text-[#768190] hover:bg-[#F3F5F7]/70 hover:text-[#1C1C1E]"
            }`}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
            {item.badge !== undefined && (
              <span
                className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                  active
                    ? isInset
                      ? "bg-[#37BD6B]/15 text-[#248A4D]"
                      : "bg-white/22 text-white"
                    : "bg-[#F3F5F7] text-[#768190]"
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
