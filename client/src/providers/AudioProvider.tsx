import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, ApiError } from '../lib/api';
import { PLAYER_KEY, clamp, readStorage, writeStorage } from '../lib/utils';
import type { AudioTrack, FocusPreset } from '../types/api';

export type RepeatMode = 'off' | 'one' | 'all';

interface PersistedPlayer {
  volume: number;
  muted: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
}

interface AudioContextValue {
  current: AudioTrack | null;
  queue: AudioTrack[];
  isPlaying: boolean;
  /** The element is buffering or fetching metadata. */
  loading: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
  error: string | null;
  /** Non-error message, e.g. a preset that could not be resolved. */
  notice: string | null;
  fadeOutSeconds: number;
  activePreset: FocusPreset | null;

  playTrack: (track: AudioTrack, queue?: AudioTrack[]) => void;
  playPreset: (presetId: string) => Promise<void>;
  toggle: () => void;
  next: () => void;
  previous: () => void;
  seek: (seconds: number) => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  setRepeat: (mode: RepeatMode) => void;
  setShuffle: (value: boolean) => void;
  stop: () => void;
  /** Called after a successful favourite action so the queue stays in sync. */
  replaceTrack: (track: AudioTrack) => void;
  clearNotice: () => void;
}

const AudioContext = createContext<AudioContextValue | null>(null);

export function AudioProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const persisted = readStorage<PersistedPlayer>(PLAYER_KEY, {
    volume: 55,
    muted: false,
    repeat: 'all',
    shuffle: false,
  });

  const [current, setCurrent] = useState<AudioTrack | null>(null);
  const [queue, setQueue] = useState<AudioTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(persisted.volume);
  const [muted, setMuted] = useState(persisted.muted);
  const [repeat, setRepeatState] = useState<RepeatMode>(persisted.repeat);
  const [shuffle, setShuffleState] = useState(persisted.shuffle);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<FocusPreset | null>(null);
  const [preferredFadeOut, setPreferredFadeOut] = useState(true);

  /** Lazily create the single audio element. Music therefore survives navigation. */
  const element = useCallback(() => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = 'metadata';
      audio.loop = false;
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  // Persist player preferences locally - they are interface state, not account data.
  useEffect(() => {
    writeStorage(PLAYER_KEY, { volume, muted, repeat, shuffle } satisfies PersistedPlayer);
  }, [volume, muted, repeat, shuffle]);

  useEffect(() => {
    const audio = element();
    audio.volume = clamp(volume, 0, 1) * 0.01 * (muted ? 0 : 1);
  }, [element, volume, muted]);

  useEffect(() => {
    const audio = element();

    const onTime = () => setCurrentTime(audio.currentTime);
    const onLoaded = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onWaiting = () => setLoading(true);
    const onPlaying = () => {
      setLoading(false);
      setIsPlaying(true);
    };
    const onPause = () => setIsPlaying(false);
    const onError = () => {
      setLoading(false);
      setIsPlaying(false);
      setError('That sound could not be played. It may be missing from the server, or your connection dropped.');
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('durationchange', onLoaded);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('durationchange', onLoaded);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
    };
  }, [element]);

  const start = useCallback(
    async (track: AudioTrack) => {
      const audio = element();
      if (!track.available || !track.streamUrl) {
        setError(track.unavailableReason ?? 'That sound is not available yet.');
        setIsPlaying(false);
        return;
      }
      setError(null);
      setNotice(null);
      setLoading(true);
      setCurrentTime(0);
      setDuration(track.durationSeconds ?? 0);
      audio.src = track.streamUrl;
      try {
        await audio.play();
        setIsPlaying(true);
        setCurrent(track);
        // Recording playback is a nicety; never block or fail the player for it.
        api.music.recordPlay(track.id).catch(() => undefined);
      } catch (playError) {
        setLoading(false);
        setIsPlaying(false);
        setCurrent(track);
        setError(
          playError instanceof DOMException && playError.name === 'NotAllowedError'
            ? 'Your browser blocked playback. Press play once more to allow sound on this page.'
            : 'That sound could not be played. Please try another track.',
        );
      }
    },
    [element],
  );

  const playTrack = useCallback(
    (track: AudioTrack, nextQueue?: AudioTrack[]) => {
      if (nextQueue) setQueue(nextQueue.filter((entry) => entry.available));
      setActivePreset(null);
      void start(track);
    },
    [start],
  );

  const pickNext = useCallback(
    (direction: 1 | -1): AudioTrack | null => {
      const playable = queue.filter((entry) => entry.available);
      if (playable.length === 0) return null;
      const index = current ? playable.findIndex((entry) => entry.id === current.id) : -1;

      if (shuffle && playable.length > 1) {
        const candidates = playable.filter((entry) => entry.id !== current?.id);
        return candidates[Math.floor(Math.random() * candidates.length)] ?? null;
      }
      if (index === -1) return playable[0] ?? null;
      const nextIndex = index + direction;
      if (nextIndex >= playable.length) return repeat === 'all' ? playable[0]! : null;
      if (nextIndex < 0) return playable[playable.length - 1]!;
      return playable[nextIndex]!;
    },
    [current, queue, repeat, shuffle],
  );

  const next = useCallback(() => {
    const track = pickNext(1);
    if (track) void start(track);
    else setIsPlaying(false);
  }, [pickNext, start]);

  const previous = useCallback(() => {
    const audio = element();
    // Standard behaviour: restart the track unless we are at the very beginning.
    if (audio.currentTime > 4) {
      audio.currentTime = 0;
      return;
    }
    const track = pickNext(-1);
    if (track) void start(track);
  }, [element, pickNext, start]);

  useEffect(() => {
    const audio = element();
    const onEnded = () => {
      if (repeat === 'one' && audio.src) {
        audio.currentTime = 0;
        void audio.play().catch(() => setIsPlaying(false));
        return;
      }
      const follow = pickNext(1);
      if (follow) void start(follow);
      else setIsPlaying(false);
    };
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [element, pickNext, repeat, start]);

  const toggle = useCallback(() => {
    const audio = element();
    if (!current) return;
    if (audio.paused) {
      void audio.play().catch(() => setIsPlaying(false));
    } else {
      audio.pause();
    }
  }, [current, element]);

  const seek = useCallback(
    (seconds: number) => {
      const audio = element();
      if (!Number.isFinite(audio.duration)) return;
      audio.currentTime = clamp(seconds, 0, audio.duration);
      setCurrentTime(audio.currentTime);
    },
    [element],
  );

  const setVolume = useCallback(
    (value: number) => {
      const safe = clamp(Math.round(value), 0, 100);
      setVolumeState(safe);
      if (safe > 0 && muted) setMuted(false);
    },
    [muted],
  );

  const toggleMute = useCallback(() => setMuted((value) => !value), []);

  const stop = useCallback(() => {
    const audio = element();
    const finish = () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      setIsPlaying(false);
      setCurrent(null);
      setCurrentTime(0);
      setDuration(0);
    };

    // Optional gentle fade so stopping is not abrupt.
    if (preferredFadeOut && !audio.paused && audio.volume > 0.02) {
      const startVolume = audio.volume;
      const startedAt = Date.now();
      const timer = window.setInterval(() => {
        const progress = Math.min(1, (Date.now() - startedAt) / 1200);
        audio.volume = startVolume * (1 - progress);
        if (progress >= 1) {
          window.clearInterval(timer);
          audio.volume = clamp(volume, 0, 1) * 0.01;
          finish();
        }
      }, 60);
    } else {
      finish();
    }
  }, [element, preferredFadeOut, volume]);

  const playPreset = useCallback(
    async (presetId: string) => {
      try {
        const result = await api.music.preset(presetId);
        setActivePreset(result.preset);
        if (result.preset.stopAudio) {
          stop();
          setNotice('Background audio stopped. The room can be quiet.');
          return;
        }
        if (!result.track) {
          setNotice(result.warning ?? 'That preset has no playable tracks yet.');
          return;
        }
        // Build a queue from the preset's category so "next" stays coherent.
        const collection = await api.music.tracks({ category: result.track.category }).catch(() => null);
        void start(result.track);
        setQueue(collection ? collection.items.filter((entry) => entry.available) : [result.track]);
      } catch (presetError) {
        setNotice(
          presetError instanceof ApiError ? presetError.message : 'That preset could not be loaded right now.',
        );
      }
    },
    [start, stop],
  );

  const replaceTrack = useCallback((track: AudioTrack) => {
    setCurrent((existing) => (existing && existing.id === track.id ? track : existing));
    setQueue((existing) => existing.map((entry) => (entry.id === track.id ? track : entry)));
  }, []);

  // Keep the fade preference in step with the account setting when it changes.
  useEffect(() => {
    void api.profile
      .get()
      .then(({ user }) => {
        setPreferredFadeOut(user.preferences.audioFadeOut);
        setVolumeState((currentVolume) => (currentVolume === 55 ? user.preferences.preferredVolume : currentVolume));
      })
      .catch(() => undefined);
  }, []);

  const value = useMemo<AudioContextValue>(
    () => ({
      current,
      queue,
      isPlaying,
      loading,
      currentTime,
      duration: duration || current?.durationSeconds || 0,
      volume,
      muted,
      repeat,
      shuffle,
      error,
      notice,
      fadeOutSeconds: preferredFadeOut ? 1.2 : 0,
      activePreset,
      playTrack,
      playPreset,
      toggle,
      next,
      previous,
      seek,
      setVolume,
      toggleMute,
      setRepeat: setRepeatState,
      setShuffle: setShuffleState,
      stop,
      replaceTrack,
      clearNotice: () => setNotice(null),
    }),
    [
      current,
      queue,
      isPlaying,
      loading,
      currentTime,
      duration,
      volume,
      muted,
      repeat,
      shuffle,
      error,
      notice,
      preferredFadeOut,
      activePreset,
      playTrack,
      playPreset,
      toggle,
      next,
      previous,
      seek,
      setVolume,
      toggleMute,
      stop,
      replaceTrack,
    ],
  );

  return <AudioContext.Provider value={value}>{children}</AudioContext.Provider>;
}

export function useAudio(): AudioContextValue {
  const context = useContext(AudioContext);
  if (!context) throw new Error('useAudio must be used inside AudioProvider');
  return context;
}
