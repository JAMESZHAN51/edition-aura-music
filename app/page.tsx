import {
  DanmakuOverlay,
  FullscreenButton,
  Logo,
  ModeSwitch,
} from "@/app/components/atoms";
import {
  AgentChat,
  ClockPanel,
  Player,
  Playlist,
  StatusBar,
} from "@/app/components/organisms";

export default function Home() {
  return (
    <div className="dot-matrix-bg flex min-h-[100dvh] items-stretch justify-stretch p-2 text-[color:var(--color-on-surface)] md:p-4 lg:p-6">
      <div
        className="flex h-[calc(100dvh-1rem)] w-full max-w-7xl flex-col overflow-hidden rounded-md border shadow-lg md:h-[calc(100dvh-2rem)]"
        style={{
          borderColor: "var(--color-outline-variant)",
          backgroundColor: "color-mix(in srgb, var(--color-surface) 97%, transparent)",
        }}
      >
        <header
          className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b px-4 py-3 md:px-6"
          style={{
            borderColor: "var(--color-outline-variant)",
            backgroundColor: "color-mix(in srgb, var(--color-surface-container-low) 94%, transparent)",
          }}
        >
          <Logo />
          <nav aria-label="Main" className="flex flex-wrap items-center gap-3 md:gap-4">
            <FullscreenButton />
            <ModeSwitch />
          </nav>
        </header>

        <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(20rem,0.9fr)] md:grid-rows-[1fr] md:gap-5 md:overflow-hidden md:p-5 lg:p-6">
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden">
            <DanmakuOverlay />
            <ClockPanel />
            <Player />
            <Playlist />
          </div>

          <div className="flex min-h-[24rem] min-w-0 flex-1 md:min-h-0">
            <AgentChat />
          </div>
        </main>

        <StatusBar />
      </div>
    </div>
  );
}
