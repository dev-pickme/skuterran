import { AppShell } from "@/components/layout/AppShell";

export default function SearchLoading() {
  return (
    <AppShell fullBleed hideMobileNav>
      <div className="mx-auto flex min-h-dvh w-full max-w-[402px] flex-col bg-[#F3F5F7]">
        <div className="sticky top-0 z-30 border-b border-[#EFEFEF] bg-white px-4 pb-3 pt-[calc(env(safe-area-inset-top)+24px)]">
          <div className="flex items-center gap-2.5">
            <div className="h-11 min-w-0 flex-1 animate-pulse rounded-full border border-[#E6EAEF] bg-[#F3F5F7]" />
            <div className="h-5 w-11 animate-pulse rounded bg-[#E7EAEE]" />
          </div>
        </div>
        <div className="space-y-2.5 px-4 pt-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[72px] animate-pulse rounded-2xl border border-[#E6EAEF] bg-white"
            />
          ))}
        </div>
      </div>
    </AppShell>
  );
}
