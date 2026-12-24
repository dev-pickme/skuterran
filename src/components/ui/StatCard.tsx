import React from "react";

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  unit?: string;
  icon: React.ReactNode;
}

export function StatCard({ label, value, unit, icon }: StatCardProps) {
  return (
    <div className="rounded-2xl border border-[#E6EAEF] bg-white p-4 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
      <div className="flex items-center justify-between text-[#768190]">
        <span className="text-[11px] font-semibold">{label}</span>
        <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#37BD6B]/12 text-[#37BD6B]">
          {icon}
        </span>
      </div>
      <div className="mt-2.5 flex flex-wrap items-baseline gap-1">
        <span className="text-lg font-bold tabular-nums text-[#1C1C1E]">
          {value}
        </span>
        {unit && <span className="text-xs font-bold text-[#37BD6B]">{unit}</span>}
      </div>
    </div>
  );
}
