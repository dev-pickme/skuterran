import React from "react";

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  unit?: string;
  icon: React.ReactNode;
}

export function StatCard({ label, value, unit, icon }: StatCardProps) {
  return (
    <div className="rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-4">
      <div className="flex items-center justify-between text-[#768190]">
        <span className="text-xs font-medium">{label}</span>
        <span className="text-[#929AA5]">{icon}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-1">
        <span className="text-lg font-bold tabular-nums text-[#1C1C1E]">
          {value}
        </span>
        {unit && <span className="text-xs text-[#768190]">{unit}</span>}
      </div>
    </div>
  );
}
