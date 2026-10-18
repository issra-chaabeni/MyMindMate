import { Heart, Info, ListMusic, Music, Pause, Play, Search, Sparkles, Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Card, CardHeader, EmptyState, Skeleton } from '../../components/ui/card';
import { Button, IconButton } from '../../components/ui/button';
import { SegmentedControl, RangeSlider } from '../../components/ui/controls';
import { Alert, ErrorState } from '../../components/ui/feedback';
import { cn } from '../../lib/utils';
import { useAudio } from '../../providers/AudioProvider';
import type { AudioTrack } from '../../types/api';
import { useFavouriteTracks, usePresets, useRecentTracks, useToggleFavourite, useTracks } from './useMusic';

export function MusicPage() {
  const audio = useAudio();
  const [params, setParams] = useSearchParams();
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'favourites' | 'recent'>('all');

  const tracks = useTracks({ category: category || undefined, search: search || undefined });
  const presets = usePresets();
  const favourites = useFavouriteTracks();
  const recent = useRecentTracks();
  const favourite = useToggleFavourite();
  const toggleFavourite = (track: AudioTrack) => favourite.mutate({ track, favourite: !track.favourite });

  const categoryList = tracks.data?.categories ?? [];
  const items = tracks.data?.items ?? [];

  // ?preset=deep-focus applies a preset as soon as the page opens.
  useEffect(() => {
    const preset = params.get('preset');
    if (!preset) return;
    void audio.playPreset(preset);
    const next = new URLSearchParams(params);
    next.delete('preset');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  return (
    <>
      <PageHeader
        eyebrow="Study With Music"
        title="Soundscapes for studying"
        description="Bundled audio that works offline, plus optional online tracks. Unavailable files are labelled honestly — nothing here fakes playback."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              audio.stop();
              toast.info('Background audio stopped. Silence is a valid choice.');
            }}
          >
            Stop audio
          </Button>
        }
      />

      {audio.error ? (
        <Alert tone="danger" title="Playback problem" className="mb-5" role="alert">
          {audio.error}
        </Alert>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <div className="space-y-5">
          {/* ------------------------------------------------------------ Presets */}
          <Card>
            <CardHeader
              icon={<Sparkles className="size-5" />}
              title="Focus presets"
              description="One click configures the player. 'Silence' stops everything."
            />
            {presets.isLoading ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-16" />
                ))}
              </div>
            ) : (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {(presets.data?.presets ?? []).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => void audio.playPreset(preset.id)}
                    aria-pressed={audio.activePreset?.id === preset.id}
                    className={cn(
                      'rounded-control border px-4 py-3 text-start transition-colors',
                      audio.activePreset?.id === preset.id
                        ? 'border-primary-soft bg-primary-quiet'
                        : 'border-line hover:border-primary-soft',
                    )}
                  >
                    <span className="block text-sm font-medium text-ink">{preset.label}</span>
                    <span className="mt-0.5 block text-xs text-subtle">{preset.description}</span>
                  </button>
                ))}
              </div>
            )}
            {audio.notice ? (
              <Alert tone="warning" className="mt-4">
                {audio.notice}
              </Alert>
            ) : null}
          </Card>

          {/* ---------------------------------------------------------- Catalogue */}
          <Card>
            <CardHeader
              icon={<Music className="size-5" />}
              title="Sound library"
              description={
                tracks.data
                  ? `${tracks.data.counts.available} playable of ${tracks.data.counts.total} in the catalogue`
                  : 'Loading the catalogue…'
              }
              action={
                <SegmentedControl
                  label="Library view"
                  size="sm"
                  value={tab}
                  onChange={setTab}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'favourites', label: 'Favourites' },
                    { value: 'recent', label: 'Recent' },
                  ]}
                />
              }
            />

            {tab === 'all' ? (
              <>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <div className="relative min-w-48 flex-1">
                    <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
                    <label className="sr-only" htmlFor="track-search">
                      Search soundscapes
                    </label>
                    <input
                      id="track-search"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search by name"
                      className="w-full rounded-control border border-line-strong bg-surface py-2.5 pe-3.5 ps-10 text-sm"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCategory('')}
                      aria-pressed={category === ''}
                      className={cn(
                        'rounded-full border px-3 py-1.5 text-xs capitalize transition-colors',
                        category === '' ? 'border-primary-soft bg-primary-quiet text-ink' : 'border-line-strong text-muted hover:text-ink',
                      )}
                    >
                      all
                    </button>
                    {categoryList.map((entry) => (
                      <button
                        key={entry}
                        type="button"
                        onClick={() => setCategory(entry)}
                        aria-pressed={category === entry}
                        className={cn(
                          'rounded-full border px-3 py-1.5 text-xs capitalize transition-colors',
                          category === entry
                            ? 'border-primary-soft bg-primary-quiet text-ink'
                            : 'border-line-strong text-muted hover:text-ink',
                        )}
                      >
                        {entry.replace(/-/g, ' ')}
                      </button>
                    ))}
                  </div>
                </div>

                {tracks.isError ? (
                  <ErrorState
                    className="mt-4"
                    title="The catalogue could not be loaded"
                    description="Check your connection and try again."
                    onRetry={() => void tracks.refetch()}
                  />
                ) : null}

                <div className="mt-4">
                  {tracks.isLoading ? (
                    <div className="space-y-2">
                      {Array.from({ length: 5 }).map((_, index) => (
                        <Skeleton key={index} className="h-16" />
                      ))}
                    </div>
                  ) : items.length === 0 ? (
                    <EmptyState
                      tone="quiet"
                      icon={<Music className="size-5" />}
                      title="No soundscapes match"
                      description="Try clearing the search or choosing another category."
                    />
                  ) : (
                    <ul className="space-y-2">
                      {items.map((track) => (
                        <TrackRow
                          key={track.id}
                          track={track}
                          onPlay={() => audio.playTrack(track, items)}
                          onFavourite={() => toggleFavourite(track)}
                          active={audio.current?.id === track.id}
                          playing={audio.current?.id === track.id && audio.isPlaying}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              </>
            ) : null}

            {tab === 'favourites' ? (
              <div className="mt-4">
                {(favourites.data?.items.length ?? 0) === 0 ? (
                  <EmptyState
                    tone="quiet"
                    icon={<Heart className="size-5" />}
                    title="No favourites yet"
                    description="Use the heart on any playable track to keep it here."
                  />
                ) : (
                  <ul className="space-y-2">
                    {(favourites.data?.items ?? []).map((track) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        onPlay={() => audio.playTrack(track, favourites.data?.items ?? [])}
                        onFavourite={() => toggleFavourite(track)}
                        active={audio.current?.id === track.id}
                        playing={audio.current?.id === track.id && audio.isPlaying}
                      />
                    ))}
                  </ul>
                )}
              </div>
            ) : null}

            {tab === 'recent' ? (
              <div className="mt-4">
                {(recent.data?.items.length ?? 0) === 0 ? (
                  <EmptyState
                    tone="quiet"
                    icon={<ListMusic className="size-5" />}
                    title="Nothing played yet"
                    description="Tracks you start will appear here for a quick return."
                  />
                ) : (
                  <ul className="space-y-2">
                    {(recent.data?.items ?? []).map((track) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        onPlay={() => audio.playTrack(track, recent.data?.items ?? [])}
                        onFavourite={() => toggleFavourite(track)}
                        active={audio.current?.id === track.id}
                        playing={audio.current?.id === track.id && audio.isPlaying}
                      />
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </Card>
        </div>

        {/* ------------------------------------------------------------ Sidebar */}
        <div className="space-y-5">
          <Card tone="quiet">
            <CardHeader icon={<Volume2 className="size-5" />} title="Player settings" level={3} />
            <div className="mt-4 space-y-4">
              <RangeSlider
                label="Volume"
                value={audio.volume}
                onChange={audio.setVolume}
                format={(value) => `${value}%`}
              />
              <div className="space-y-2">
                <p className="text-sm font-medium text-ink">Repeat</p>
                <SegmentedControl
                  label="Repeat mode"
                  size="sm"
                  value={audio.repeat}
                  onChange={audio.setRepeat}
                  options={[
                    { value: 'off', label: 'Off' },
                    { value: 'all', label: 'All' },
                    { value: 'one', label: 'One' },
                  ]}
                />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-ink">Order</p>
                <SegmentedControl
                  label="Play order"
                  size="sm"
                  value={audio.shuffle ? 'shuffle' : 'inorder'}
                  onChange={(value) => audio.setShuffle(value === 'shuffle')}
                  options={[
                    { value: 'inorder', label: 'In order' },
                    { value: 'shuffle', label: 'Shuffle' },
                  ]}
                />
              </div>
              <Button
                variant="outline"
                block
                size="sm"
                onClick={audio.toggleMute}
                icon={audio.muted ? <Volume2 aria-hidden className="size-4" /> : undefined}
              >
                {audio.muted ? 'Unmute' : 'Mute'}
              </Button>
            </div>
          </Card>

          <Card tone="accent">
            <CardHeader icon={<Info className="size-5" />} title="Where the audio comes from" level={3} />
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li>
                <strong className="font-medium text-ink">Bundled</strong> tracks are generated tone and noise loops
                released as public domain. They work with no internet connection.
              </li>
              <li>
                <strong className="font-medium text-ink">Remote</strong> tracks stream from an external URL and need a
                connection.
              </li>
              <li>
                A track whose file is missing is marked <em>unavailable</em> with the reason and the file it expects. It
                is never shown as a working control.
              </li>
            </ul>
          </Card>

          <Card tone="quiet">
            <CardHeader icon={<Music className="size-5" />} title="Add your own audio" level={3} />
            <p className="mt-3 text-sm text-muted">
              Drop licensed files into <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs">client/public/audio</code>{' '}
              using the filenames the catalogue expects, then reload this page. The README lists every expected filename.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}

function TrackRow({
  track,
  onPlay,
  onFavourite,
  active,
  playing,
}: {
  track: AudioTrack;
  onPlay: () => void;
  onFavourite: () => void;
  active: boolean;
  playing: boolean;
}) {
  return (
    <li
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-control border px-4 py-3',
        active ? 'border-primary-soft bg-primary-quiet' : 'border-line bg-surface-2',
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onPlay}
          disabled={!track.available}
          aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`}
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-full transition-colors',
            track.available
              ? 'bg-primary text-on-primary hover:bg-primary-hover'
              : 'cursor-not-allowed bg-surface text-subtle',
          )}
        >
          {playing ? <Pause aria-hidden className="size-4.5" /> : <Play aria-hidden className="size-4.5" />}
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">{track.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-subtle">
            <span className="capitalize">{track.category.replace(/-/g, ' ')}</span>
            {track.available ? (
              <span>{track.requiresInternet ? '· streams online' : '· bundled, plays offline'}</span>
            ) : (
              <span className="text-warning">· unavailable</span>
            )}
          </p>
          {!track.available && track.unavailableReason ? (
            <p className="mt-1 max-w-prose text-xs text-warning">{track.unavailableReason}</p>
          ) : null}
          {track.description && track.available ? (
            <p className="mt-1 max-w-prose text-xs text-muted">{track.description}</p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {track.sourceType === 'remote' && track.available ? <Badge tone="accent">online</Badge> : null}
        {track.license ? (
          <span className="hidden max-w-40 truncate text-xs text-subtle sm:block" title={track.license}>
            {track.license}
          </span>
        ) : null}
        <IconButton
          label={track.favourite ? `Remove ${track.title} from favourites` : `Save ${track.title} to favourites`}
          variant={track.favourite ? 'soft' : 'ghost'}
          onClick={onFavourite}
        >
          <Heart aria-hidden className="size-4" fill={track.favourite ? 'currentColor' : 'none'} />
        </IconButton>
      </div>
    </li>
  );
}
