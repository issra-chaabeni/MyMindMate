import { Heart, ListMusic, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAudio } from '../../providers/AudioProvider';
import { formatClock } from '../../lib/utils';
import { useToggleFavourite } from '../../features/music/useMusic';
import { Badge } from '../ui/card';
import { Hint, RangeSlider } from '../ui/controls';
import { IconButton } from '../ui/button';

/**
 * The player is rendered once, above the page content, so switching pages never
 * interrupts playback and the controls are always one keystroke away.
 */
export function PlayerBar() {
  const audio = useAudio();
  const favourite = useToggleFavourite();

  if (!audio.current) return null;

  const track = audio.current;
  const duration = audio.duration || track.durationSeconds || 0;
  const unavailable = !track.available;

  return (
    <div
      className="sticky bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80"
      role="region"
      aria-label="Soundscape player"
    >
      <div className="mm-container py-3">
        {audio.error ? (
          <p className="mb-2 text-sm text-danger" role="alert">
            {audio.error}
          </p>
        ) : null}

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
          {/* Track identity */}
          <div className="flex min-w-0 items-center gap-3 lg:w-72">
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-quiet text-primary"
            >
              <ListMusic className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">{track.title}</p>
              <p className="truncate text-xs text-subtle">
                {track.category.replace(/-/g, ' ')}
                {track.requiresInternet ? ' · needs internet' : ' · bundled'}
              </p>
            </div>
            {unavailable ? <Badge tone="warning">unavailable</Badge> : null}
          </div>

          {/* Transport + progress */}
          <div className="flex flex-1 flex-col gap-2">
            <div className="flex items-center justify-center gap-1.5">
              <IconButton
                label={audio.shuffle ? 'Shuffle on' : 'Shuffle off'}
                variant={audio.shuffle ? 'soft' : 'ghost'}
                onClick={() => audio.setShuffle(!audio.shuffle)}
                disabled={unavailable}
              >
                <Shuffle aria-hidden className="size-4" />
              </IconButton>
              <IconButton label="Previous track" onClick={audio.previous} disabled={unavailable}>
                <SkipBack aria-hidden className="size-5" />
              </IconButton>
              <button
                type="button"
                onClick={audio.toggle}
                disabled={unavailable || audio.loading}
                aria-label={audio.isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                className="grid size-11 place-items-center rounded-full bg-primary text-on-primary shadow-soft transition-colors hover:bg-primary-hover disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {audio.isPlaying ? <Pause aria-hidden className="size-5" /> : <Play aria-hidden className="size-5" />}
              </button>
              <IconButton label="Next track" onClick={audio.next} disabled={unavailable}>
                <SkipForward aria-hidden className="size-5" />
              </IconButton>
              <IconButton
                label={audio.repeat === 'off' ? 'Repeat off' : audio.repeat === 'one' ? 'Repeat one track' : 'Repeat all'}
                variant={audio.repeat === 'off' ? 'ghost' : 'soft'}
                disabled={unavailable}
                onClick={() => audio.setRepeat(audio.repeat === 'off' ? 'all' : audio.repeat === 'all' ? 'one' : 'off')}
              >
                {audio.repeat === 'one' ? (
                  <Repeat1 aria-hidden className="size-4" />
                ) : (
                  <Repeat aria-hidden className="size-4" />
                )}
              </IconButton>
            </div>

            <div className="flex items-center gap-3">
              <span className="w-10 text-end text-xs tabular-nums text-subtle">{formatClock(audio.currentTime)}</span>
              <input
                type="range"
                min={0}
                max={Math.max(1, duration)}
                step={1}
                value={Math.min(audio.currentTime, duration || 0)}
                onChange={(event) => audio.seek(Number(event.target.value))}
                disabled={unavailable || duration === 0}
                aria-label={`Seek within ${track.title}`}
                className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-surface-2 accent-[var(--primary)] disabled:cursor-not-allowed"
                style={{ accentColor: 'var(--primary)' }}
              />
              <span className="w-10 text-xs tabular-nums text-subtle">{formatClock(duration)}</span>
            </div>
          </div>

          {/* Secondary controls */}
          <div className="flex items-center justify-between gap-2 lg:w-72 lg:justify-end">
            <IconButton
              label={track.favourite ? 'Remove from favourites' : 'Save to favourites'}
              variant={track.favourite ? 'soft' : 'ghost'}
              onClick={() => favourite.mutate({ track, favourite: !track.favourite })}
              loading={favourite.isPending}
            >
              <Heart aria-hidden className="size-4" fill={track.favourite ? 'currentColor' : 'none'} />
            </IconButton>

            <div className="hidden w-32 sm:block">
              <RangeSlider
                label="Volume"
                value={audio.volume}
                onChange={audio.setVolume}
                format={(value) => `${value}%`}
              />
            </div>

            <IconButton
              label={audio.muted ? 'Unmute' : 'Mute'}
              onClick={audio.toggleMute}
              className="sm:hidden"
            >
              {audio.muted || audio.volume === 0 ? (
                <VolumeX aria-hidden className="size-4" />
              ) : audio.volume < 45 ? (
                <Volume1 aria-hidden className="size-4" />
              ) : (
                <Volume2 aria-hidden className="size-4" />
              )}
            </IconButton>

            <Hint content="Open Study With Music">
              <Link
                to="/music"
                className="rounded-lg p-2 text-subtle transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                aria-label="Open Study With Music"
              >
                <ListMusic aria-hidden className="size-4" />
              </Link>
            </Hint>

            <IconButton label="Stop audio" onClick={audio.stop}>
              <X aria-hidden className="size-4" />
            </IconButton>
          </div>
        </div>

        {audio.notice ? (
          <p className="mt-2 flex items-center justify-between gap-3 rounded-control bg-surface-2 px-3 py-2 text-sm text-muted">
            <span>{audio.notice}</span>
            <button
              type="button"
              className="shrink-0 text-xs text-primary underline"
              onClick={audio.clearNotice}
            >
              Dismiss
            </button>
          </p>
        ) : null}
      </div>
    </div>
  );
}
