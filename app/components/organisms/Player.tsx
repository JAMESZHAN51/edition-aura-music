"use client";

import { useEffect } from "react";
import { Badge } from "@/app/components/atoms/Badge";
import { ControlBar } from "@/app/components/molecules/ControlBar";
import { SeekBar } from "@/app/components/molecules/SeekBar";
import { TrackInfo } from "@/app/components/molecules/TrackInfo";
import { VolumeControl } from "@/app/components/molecules/VolumeControl";
import { usePlayer } from "@/app/context/PlayerContext";

export function Player() {
  const {
    state,
    next,
    prev,
    togglePlay,
    stop,
    seek,
    setVolume,
    cycleMode,
    dismissError,
    clearQueue,
  } = usePlayer();

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable) return;
      if (e.code === "Space") {
        e.preventDefault();
        void togglePlay();
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        seek(state.progress + 5);
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        seek(state.progress - 5);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setVolume(state.volume + 0.05);
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setVolume(state.volume - 0.05);
        return;
      }
      if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        cycleMode();
        return;
      }
      if ((e.key === "Backspace" || e.key === "Delete") && e.metaKey) {
        e.preventDefault();
        clearQueue();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [togglePlay, seek, state.progress, state.volume, setVolume, cycleMode, clearQueue]);

  return (
    <div
      className="flex flex-col gap-5 rounded-sm border p-4 md:p-5"
      style={{
        borderColor: "var(--color-surface-container-high)",
        backgroundColor: "color-mix(in srgb, var(--color-surface-container-low) 88%, transparent)",
      }}
    >
      <TrackInfo
        track={state.current}
        playing={state.playing}
        playbackMode={state.playbackMode}
      />
      {state.errorMessage && (
        <button
          type="button"
          onClick={dismissError}
          className="flex flex-wrap items-center justify-between gap-3 rounded-sm border px-3 py-2 text-left"
          style={{
            borderColor: "color-mix(in srgb, var(--color-error) 35%, var(--color-outline-variant))",
            backgroundColor: "color-mix(in srgb, var(--color-error) 8%, transparent)",
          }}
        >
          <div className="flex items-center gap-2">
            <Badge label="STREAM_ERROR" variant="error" />
            <span className="text-sm" style={{ fontFamily: "var(--font-body)", color: "var(--color-error)" }}>
              {state.errorMessage}
            </span>
          </div>
          <span className="text-[10px] uppercase tracking-[0.14em]" style={{ fontFamily: "var(--font-headline)", color: "var(--color-outline)" }}>
            click to dismiss
          </span>
        </button>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <ControlBar
          playing={state.playing}
          playbackMode={state.playbackMode}
          onPrev={prev}
          onToggle={togglePlay}
          onNext={next}
          onStop={stop}
          onCycleMode={cycleMode}
        />
        <VolumeControl volume={state.volume} onChange={setVolume} />
      </div>
      <SeekBar progress={state.progress} duration={state.duration} playing={state.playing} onSeek={seek} />
      <p className="text-[11px] uppercase tracking-[0.14em] opacity-60" style={{ fontFamily: "var(--font-headline)" }}>
        shortcuts: space play/pause · ←/→ seek · ↑/↓ volume · R mode · Cmd/Ctrl+Del clear
      </p>
    </div>
  );
}
