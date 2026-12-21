import { AppShell } from "@/components/layout/AppShell";

export default function SearchLoading() {
  return (
    <AppShell fullBleed hideMobileNav>
      <div className="mx-auto flex min-h-dvh w-full max-w-[402px] gap-3 px-6 pt-[calc(env(safe-area-inset-top)+44px)]">
        <div className="h-[42px] min-w-0 flex-1 rounded-3xl border border-[#B6FF29] bg-[#14181E]/50" />
        <div className="flex h-[42px] shrink-0 items-center justify-center rounded-full border border-[#FEFFFF]/70 px-6 py-2 text-xs text-[#FEFFFF]/70">Close</div>
      </div>
    </AppShell>
  );
}
