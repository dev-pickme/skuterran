import React from "react";
import type { Trip } from "@/types/database";

export function isSameLocalDate(iso: string, dateStr: string): boolean {
  const d = new Date(iso);
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
  return local === dateStr;
}

export function getTodayLocalStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
}

export function StatusBadge({ status }: { status: Trip["status"] }) {
  const styles: Record<Trip["status"], string> = {
    completed: "bg-[#B6FF29]/20 text-[#B6FF29] border-[#B6FF29]",
    paused: "bg-amber-400/15 text-amber-300 border-amber-400/30",
    interrupted: "bg-[#F06464]/15 text-[#F06464] border-[#F06464]/30",
    active: "bg-sky-400/15 text-sky-300 border-sky-400/30",
  };
  const labels: Record<Trip["status"], string> = {
    completed: "Completed",
    paused: "Paused",
    interrupted: "Interrupted",
    active: "Active",
  };
  return (
    <span
      className={`inline-flex items-center rounded-xl border px-2 py-1 text-[10px] font-bold leading-none ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}
