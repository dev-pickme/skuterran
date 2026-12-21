import { AppShell } from "@/components/layout/AppShell";

export default function HomeLoading() {
  return (
    <AppShell fullBleed>
      <div className="min-h-dvh bg-[#0B0D10] pb-32">
        <div className="relative h-[250px] overflow-hidden rounded-b-3xl bg-[linear-gradient(180deg,#010101_0%,#24282B_100%)]">
          <img src="/figma/home-glow-left.svg" alt="" width="592" height="592" className="absolute left-[-365px] top-[38px]" />
          <img src="/figma/home-glow-right.svg" alt="" width="432" height="432" className="absolute right-[-254px] top-[6px]" />
        </div>
        <div className="relative mx-auto -mt-9 w-full max-w-4xl space-y-6 px-5">
          <div className="space-y-3">
            <div className="h-[87px] animate-pulse rounded-xl border border-[#282E38] bg-[#14181E]" />
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-[71px] animate-pulse rounded-xl border border-[#282E38] bg-[#14181E]" />)}
            </div>
          </div>
          <div className="space-y-4">
            <div className="h-3 w-12 animate-pulse rounded bg-[#282E38]" />
            <div className="grid grid-cols-3 gap-3">
              {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-[76px] animate-pulse rounded-xl bg-[#14181E]" />)}
            </div>
          </div>
          <div className="h-32 animate-pulse rounded-xl border border-[#282E38] bg-[#14181E]" />
        </div>
      </div>
    </AppShell>
  );
}
