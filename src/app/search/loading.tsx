import { AppShell } from "@/components/layout/AppShell";

export default function SearchLoading() {
  return (
    <AppShell fullBleed hideMobileNav>
      <div className="page-container page-container--search flex min-h-dvh gap-3 pt-[calc(env(safe-area-inset-top)+44px)]">
        <div className="h-[42px] min-w-0 flex-1 rounded-3xl border border-[#37BD6B] bg-[#FAFAFA]/50" />
        <div className="flex h-[42px] shrink-0 items-center justify-center rounded-full border border-[#E0E5E9]/70 px-6 py-2 text-xs text-[#1C1C1E]/70">Close</div>
      </div>
    </AppShell>
  );
}
