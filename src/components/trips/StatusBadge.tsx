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
    completed: "bg-[#37BD6B]/15 text-[#248A4D] border-[#37BD6B]/35",
    paused: "bg-amber-500/10 text-amber-700 border-amber-500/35",
    interrupted: "bg-[#F06464]/15 text-[#C43C3C] border-[#F06464]/35",
    active: "bg-sky-500/10 text-sky-700 border-sky-500/35",
  };
  const labels: Record<Trip["status"], string> = {
    completed: "Completed",
    paused: "Paused",
    interrupted: "Interrupted",
    active: "Active",
  };
  return (
    <span
      className={`inline-flex items-center rounded-xl border px-2 py-1 text-xs font-bold leading-none ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}
