import React from "react";

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  unit?: string;
  icon: React.ReactNode;
}

export function StatCard({ label, value, unit, icon }: StatCardProps) {
  return (
    <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5">
      <div className="flex items-center justify-between text-[#929AA5]">
        <span className="text-[11px] font-medium">{label}</span>
        {icon}
      </div>
      <div className="mt-1.5 flex items-baseline gap-1">
        <span className="text-lg sm:text-xl font-bold tabular-nums text-[#F5F7FA]">
          {value}
        </span>
        {unit && <span className="text-[10px] text-[#929AA5]">{unit}</span>}
      </div>
    </div>
  );
}
