"use client";

import type { PlaybackMode, Track, PlayerState } from "@/app/lib/types";
import { useAudioPlayer } from "@/app/hooks/useAudioPlayer";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

const PLAYER_STORAGE_KEY = "aura-player-playback-state";

type PersistedPlayerState = {
  playlist: Track[];
  currentTrackId: string | null;
  playbackMode: PlaybackMode;
  volume: number;
};

function getInitialPlayerState(): PersistedPlayerState {
  if (typeof window === "undefined") {
    return {
      playlist: [],
      currentTrackId: null,
      playbackMode: "loop-all",
      volume: 0.8,
    };
  }

  try {
    const raw = window.localStorage.getItem(PLAYER_STORAGE_KEY);
    if (!raw) {
      return {
        playlist: [],
        currentTrackId: null,
        playbackMode: "loop-all",
        volume: 0.8,
      };
    }

    const parsed = JSON.parse(raw) as Partial<PersistedPlayerState>;
    const playlist = Array.isArray(parsed.playlist) ? parsed.playlist : [];
    const playbackMode =
      parsed.playbackMode === "repeat-one" || parsed.playbackMode === "shuffle"
        ? parsed.playbackMode
        : "loop-all";
    const volume =
      typeof parsed.volume === "number" && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(1, parsed.volume))
        : 0.8;
    const currentTrackId =
      typeof parsed.currentTrackId === "string" ? parsed.currentTrackId : null;

    return { playlist, currentTrackId, playbackMode, volume };
  } catch {
    return {
      playlist: [],
      currentTrackId: null,
      playbackMode: "loop-all",
      volume: 0.8,
    };
  }
}

function getNextShuffleIndex(current: number, size: number) {
  if (size <= 1) return current >= 0 ? current : 0;
  let next = current;
  while (next === current) {
    next = Math.floor(Math.random() * size);
  }
  return next;
}

function cyclePlaybackMode(mode: PlaybackMode): PlaybackMode {
  if (mode === "loop-all") return "repeat-one";
  if (mode === "repeat-one") return "shuffle";
  return "loop-all";
}

type PlayerCtx = {
  state: PlayerState;
  playTrack: (track: Track, playlist?: Track[]) => void;
  addTracks: (tracks: Track[]) => void;
  removeTrack: (trackId: string) => void;
  moveTrack: (fromTrackId: string, toTrackId: string) => void;
  clearQueue: () => void;
  next: () => void;
  prev: () => void;
  togglePlay: () => void | Promise<void>;
  seek: (n: number) => void;
  setVolume: (n: number) => void;
  stop: () => void;
  cycleMode: () => void;
  dismissError: () => void;
  audioRef: React.RefObject<HTMLAudioElement | null>;
};

const PlayerContext = createContext<PlayerCtx | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const initialState = getInitialPlayerState();
  const [playlist, setPlaylist] = useState<Track[]>(initialState.playlist);
  const [index, setIndex] = useState(() => {
    if (!initialState.playlist.length || !initialState.currentTrackId) return -1;
    return initialState.playlist.findIndex(
      (track) => track.id === initialState.currentTrackId
    );
  });
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>(
    initialState.playbackMode
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const playlistRef = useRef<Track[]>([]);
  const indexRef = useRef(-1);
  const playbackModeRef = useRef<PlaybackMode>(playbackMode);
  const playTrackInternalRef = useRef<(track: Track) => void>(() => {});

  useEffect(() => {
    playlistRef.current = playlist;
  }, [playlist]);

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    playbackModeRef.current = playbackMode;
  }, [playbackMode]);

  const handleEnded = useCallback(() => {
    const pl = playlistRef.current;
    if (!pl.length) return;
    const currentIndex = indexRef.current;
    const mode = playbackModeRef.current;

    if (mode === "repeat-one") {
      const currentTrack = pl[currentIndex];
      if (currentTrack) {
        playTrackInternalRef.current(currentTrack);
      }
      return;
    }

    let nextIndex = currentIndex;
    if (mode === "shuffle") {
      nextIndex = getNextShuffleIndex(currentIndex, pl.length);
    } else {
      if (currentIndex >= pl.length - 1) {
        nextIndex = 0;
      } else {
        nextIndex = currentIndex + 1;
      }
    }

    const nextTrack = pl[nextIndex];
    setIndex(nextIndex);
    indexRef.current = nextIndex;
    if (nextTrack) playTrackInternalRef.current(nextTrack);
  }, []);

  const handleAudioError = useCallback(() => {
    const currentTrack = playlistRef.current[indexRef.current] ?? null;
    if (!currentTrack) {
      setErrorMessage("AUDIO_STREAM_FAILED");
      return;
    }
    setErrorMessage(`STREAM_FAILED · ${currentTrack.title}`);
  }, []);

  const {
    audioRef,
    playing,
    progress,
    duration,
    volume,
    toggle,
    seek,
    setVolume,
    playTrack,
    pause,
  } = useAudioPlayer({
    initialVolume: initialState.volume,
    onEnded: handleEnded,
    onError: handleAudioError,
  });

  useEffect(() => {
    playTrackInternalRef.current = playTrack;
  }, [playTrack]);

  const current =
    index >= 0 && index < playlist.length ? playlist[index] ?? null : null;

  const addTracks = useCallback((tracks: Track[]) => {
    setPlaylist((prev) => {
      const ids = new Set(prev.map((t) => t.id));
      const fresh = tracks.filter((t) => !ids.has(t.id));
      if (!fresh.length) return prev;
      const next = [...prev, ...fresh];
      playlistRef.current = next;
      return next;
    });

    if (indexRef.current < 0) {
      const cur = playlistRef.current;
      const first = cur[0];
      if (first) {
        setErrorMessage(null);
        setIndex(0);
        indexRef.current = 0;
        playTrack(first);
      }
    }
  }, [playTrack]);

  const removeTrack = useCallback(
    (trackId: string) => {
      setPlaylist((prev) => {
        const rmIdx = prev.findIndex((t) => t.id === trackId);
        if (rmIdx < 0) return prev;
        const next = [...prev];
        next.splice(rmIdx, 1);
        playlistRef.current = next;

        const curIdx = indexRef.current;

        if (rmIdx === curIdx) {
          // removing the currently playing track
          if (next.length === 0) {
            setIndex(-1);
            indexRef.current = -1;
            setErrorMessage(null);
            pause();
          } else {
            const newIdx = Math.min(rmIdx, next.length - 1);
            setIndex(newIdx);
            indexRef.current = newIdx;
            const t = next[newIdx];
            if (t) {
              setErrorMessage(null);
              playTrack(t);
            }
          }
        } else if (rmIdx < curIdx) {
          // removed a track before current — shift index back
          const newIdx = curIdx - 1;
          setIndex(newIdx);
          indexRef.current = newIdx;
        }
        // rmIdx > curIdx: index unchanged

        return next;
      });
    },
    [playTrack, pause]
  );

  const moveTrack = useCallback(
    (fromTrackId: string, toTrackId: string) => {
      if (fromTrackId === toTrackId) return;

      setPlaylist((prev) => {
        const fromIndex = prev.findIndex((track) => track.id === fromTrackId);
        const toIndex = prev.findIndex((track) => track.id === toTrackId);
        if (fromIndex < 0 || toIndex < 0) return prev;

        const next = [...prev];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved!);
        playlistRef.current = next;

        const currentTrackId = prev[indexRef.current]?.id ?? null;
        if (currentTrackId) {
          const nextCurrentIndex = next.findIndex(
            (track) => track.id === currentTrackId
          );
          setIndex(nextCurrentIndex);
          indexRef.current = nextCurrentIndex;
        }

        return next;
      });
    },
    []
  );

  const playTrackWrapped = useCallback(
    (track: Track, pl?: Track[]) => {
      setErrorMessage(null);
      if (pl?.length) {
        const nextPl = [...pl];
        const i = Math.max(nextPl.findIndex((t) => t.id === track.id), 0);
        setPlaylist(nextPl);
        playlistRef.current = nextPl;
        setIndex(i);
        indexRef.current = i;
        playTrack(track);
      } else {
        const cur = playlistRef.current;
        const i = cur.findIndex((t) => t.id === track.id);
        if (i >= 0) {
          setIndex(i);
          indexRef.current = i;
          playTrack(track);
        } else {
          const single = [track];
          setPlaylist(single);
          playlistRef.current = single;
          setIndex(0);
          indexRef.current = 0;
          playTrack(track);
        }
      }
    },
    [playTrack]
  );

  const next = useCallback(() => {
    const i = indexRef.current;
    const pl = playlistRef.current;
    if (!pl.length) return;
    const ni =
      playbackModeRef.current === "shuffle"
        ? getNextShuffleIndex(i, pl.length)
        : i < 0
          ? 0
          : (i + 1) % pl.length;
    if (ni === i && i >= 0 && pl.length === 1) return;
    setIndex(ni);
    indexRef.current = ni;
    const t = pl[ni];
    if (t) {
      setErrorMessage(null);
      playTrack(t);
    }
  }, [playTrack]);

  const prev = useCallback(() => {
    const i = indexRef.current;
    const pl = playlistRef.current;
    if (!pl.length || i <= 0) return;
    const ni = Math.max(0, i - 1);
    setIndex(ni);
    indexRef.current = ni;
    const t = pl[ni];
    if (t) {
      setErrorMessage(null);
      playTrack(t);
    }
  }, [playTrack]);

  const togglePlayWrapped = useCallback(() => {
    const selectedTrack =
      indexRef.current >= 0 ? playlistRef.current[indexRef.current] : null;
    if (selectedTrack) {
      const hasSource = Boolean(audioRef.current?.currentSrc);
      if (!hasSource) {
        setErrorMessage(null);
        playTrack(selectedTrack);
        return;
      }
    }

    if (indexRef.current < 0 || !selectedTrack) {
      const first = playlistRef.current[0];
      if (!first) return;
      setErrorMessage(null);
      setIndex(0);
      indexRef.current = 0;
      playTrack(first);
      return;
    }
    return toggle();
  }, [toggle, playTrack, audioRef]);

  const stop = useCallback(() => {
    pause();
    seek(0);
  }, [pause, seek]);

  const clearQueue = useCallback(() => {
    pause();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
    }
    setPlaylist([]);
    playlistRef.current = [];
    setIndex(-1);
    indexRef.current = -1;
    setErrorMessage(null);
  }, [audioRef, pause]);

  const cycleModeWrapped = useCallback(() => {
    setPlaybackMode((prev) => cyclePlaybackMode(prev));
  }, []);

  const dismissError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(
      PLAYER_STORAGE_KEY,
      JSON.stringify({
        playlist,
        currentTrackId: current?.id ?? null,
        playbackMode,
        volume,
      } satisfies PersistedPlayerState)
    );
  }, [playlist, current?.id, playbackMode, volume]);

  const state: PlayerState = useMemo(
    () => ({
      current,
      playlist,
      index: index < 0 ? 0 : index,
      playing,
      progress,
      duration,
      volume,
      playbackMode,
      errorMessage,
    }),
    [
      current,
      playlist,
      index,
      playing,
      progress,
      duration,
      volume,
      playbackMode,
      errorMessage,
    ]
  );

  const ctx: PlayerCtx = useMemo(
    () => ({
      state,
      playTrack: playTrackWrapped,
      addTracks,
      removeTrack,
      moveTrack,
      clearQueue,
      next,
      prev,
      togglePlay: togglePlayWrapped,
      seek,
      setVolume,
      stop,
      cycleMode: cycleModeWrapped,
      dismissError,
      audioRef,
    }),
    [
      state,
      playTrackWrapped,
      addTracks,
      removeTrack,
      moveTrack,
      clearQueue,
      next,
      prev,
      togglePlayWrapped,
      seek,
      setVolume,
      stop,
      cycleModeWrapped,
      dismissError,
      audioRef,
    ]
  );

  return (
    <PlayerContext.Provider value={ctx}>
      <audio ref={audioRef} className="hidden" preload="metadata" aria-hidden />
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const v = useContext(PlayerContext);
  if (!v) throw new Error("usePlayer must be used within PlayerProvider");
  return v;
}
