import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env';
import { notFound } from '../lib/errors';
import { prisma } from '../lib/prisma';

/**
 * Where bundled audio lives. Files are served by the client from its `public`
 * folder, so the API only needs to know how to check that they exist.
 */
export const AUDIO_DIR = path.join(env.repoRoot, 'client', 'public', 'audio');

export interface TrackView {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string | null;
  sourceType: string;
  /** Relative URL the browser can play, or null when the file is missing. */
  streamUrl: string | null;
  durationSeconds: number | null;
  available: boolean;
  /** Plain-language explanation shown in the UI when a track cannot play. */
  unavailableReason: string | null;
  requiresInternet: boolean;
  license: string | null;
  attribution: string | null;
  favourite: boolean;
}

export interface FocusPreset {
  id: string;
  label: string;
  description: string;
  /** Track slugs tried in order; the first available one wins. */
  trackSlugs: string[];
  stopAudio?: boolean;
}

/**
 * Presets are configuration, not UI logic: each one resolves to real catalogue
 * entries and silently skips anything whose file is missing.
 */
export const FOCUS_PRESETS: FocusPreset[] = [
  {
    id: 'deep-focus',
    label: 'Deep Focus',
    description: 'Instrumental music with minimal distraction.',
    trackSlugs: ['lofi-quiet-pages', 'piano-study-room', 'brown-noise'],
  },
  {
    id: 'rainy-study-day',
    label: 'Rainy Study Day',
    description: 'Gentle rain without thunder.',
    trackSlugs: ['rain-on-window', 'rain-distant'],
  },
  {
    id: 'soft-morning',
    label: 'Soft Morning',
    description: 'Soft piano and light ambience.',
    trackSlugs: ['piano-morning-light', 'piano-study-room', 'forest-birdsong'],
  },
  {
    id: 'quiet-library',
    label: 'Quiet Library',
    description: 'Very subtle ambient sound.',
    trackSlugs: ['brown-noise', 'white-noise-soft'],
  },
  {
    id: 'rest-mode',
    label: 'Rest Mode',
    description: 'Calm nature sounds for a real break.',
    trackSlugs: ['ocean-waves', 'forest-birdsong', 'fireplace-crackle'],
  },
  {
    id: 'silence',
    label: 'Silence',
    description: 'Stop all background audio.',
    trackSlugs: [],
    stopAudio: true,
  },
];

type TrackRow = {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string | null;
  sourceType: string;
  filePath: string | null;
  remoteUrl: string | null;
  durationSeconds: number | null;
  available: boolean;
  license: string | null;
  attribution: string | null;
};

/** Availability is decided here, from the filesystem, never from a stale flag. */
export function resolveAudio(track: TrackRow): {
  available: boolean;
  streamUrl: string | null;
  unavailableReason: string | null;
  requiresInternet: boolean;
} {
  if (track.sourceType === 'local') {
    if (!track.filePath) {
      return {
        available: false,
        streamUrl: null,
        unavailableReason: 'This track has no file configured yet.',
        requiresInternet: false,
      };
    }
    const absolute = path.join(AUDIO_DIR, track.filePath);
    const exists = fs.existsSync(absolute);
    return {
      available: exists,
      streamUrl: exists ? `/audio/${track.filePath}` : null,
      unavailableReason: exists
        ? null
        : `The audio file "${track.filePath}" is not in client/public/audio yet. See README → Audio assets.`,
      requiresInternet: false,
    };
  }

  if (track.sourceType === 'remote') {
    return track.remoteUrl
      ? { available: true, streamUrl: track.remoteUrl, unavailableReason: null, requiresInternet: true }
      : {
          available: false,
          streamUrl: null,
          unavailableReason: 'No remote audio URL is configured for this track.',
          requiresInternet: true,
        };
  }

  return {
    available: false,
    streamUrl: null,
    unavailableReason: 'This track is a placeholder waiting for a licensed audio file.',
    requiresInternet: false,
  };
}

function toView(track: TrackRow, favourites: Set<string>): TrackView {
  const resolved = resolveAudio(track);
  return {
    id: track.id,
    slug: track.slug,
    title: track.title,
    category: track.category,
    description: track.description,
    sourceType: track.sourceType,
    streamUrl: resolved.streamUrl,
    durationSeconds: track.durationSeconds,
    available: resolved.available,
    unavailableReason: resolved.unavailableReason,
    requiresInternet: resolved.requiresInternet,
    license: track.license,
    attribution: track.attribution,
    favourite: favourites.has(track.id),
  };
}

export async function listTracks(input: {
  userId?: string;
  category?: string;
  search?: string;
  favouritesOnly?: boolean;
}) {
  const tracks = await prisma.audioTrack.findMany({
    where: {
      ...(input.category ? { category: input.category } : {}),
      ...(input.search ? { title: { contains: input.search, mode: 'insensitive' as const } } : {}),
    },
    orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }],
  });

  let favouriteIds = new Set<string>();
  if (input.userId) {
    const rows = await prisma.favouriteTrack.findMany({ where: { userId: input.userId }, select: { trackId: true } });
    favouriteIds = new Set(rows.map((row) => row.trackId));
  }

  let views = tracks.map((track) => toView(track as TrackRow, favouriteIds));
  if (input.favouritesOnly) views = views.filter((view) => view.favourite);

  const categories = [...new Set(views.map((view) => view.category))];
  return {
    items: views,
    categories,
    counts: {
      total: views.length,
      available: views.filter((view) => view.available).length,
      unavailable: views.filter((view) => !view.available).length,
    },
  };
}

export async function getTrack(userId: string, id: string): Promise<TrackView> {
  const track = await prisma.audioTrack.findUnique({ where: { id } });
  if (!track) throw notFound('That track does not exist.');
  const favourite = await prisma.favouriteTrack.findUnique({ where: { userId_trackId: { userId, trackId: id } } });
  return toView(track as TrackRow, favourite ? new Set([id]) : new Set());
}

/** Resolves a preset to the first playable track, skipping missing files. */
export async function resolvePreset(presetId: string) {
  const preset = FOCUS_PRESETS.find((entry) => entry.id === presetId);
  if (!preset) throw notFound('That preset does not exist.');

  const tracks = await prisma.audioTrack.findMany({ where: { slug: { in: preset.trackSlugs } } });
  const ordered = preset.trackSlugs
    .map((slug) => tracks.find((track) => track.slug === slug))
    .filter((track): track is (typeof tracks)[number] => Boolean(track));

  const resolved = ordered.map((track) => toView(track as TrackRow, new Set()));
  const playable = resolved.find((view) => view.available) ?? null;

  return {
    preset: { id: preset.id, label: preset.label, description: preset.description, stopAudio: Boolean(preset.stopAudio) },
    track: playable,
    /** Present when the preset matched catalogue entries whose files are missing. */
    warning:
      !playable && !preset.stopAudio
        ? 'None of the tracks in this preset have audio files yet. Add them to client/public/audio, or pick another track.'
        : null,
  };
}

export async function toggleFavourite(userId: string, trackId: string, favourite: boolean): Promise<TrackView> {
  const track = await prisma.audioTrack.findUnique({ where: { id: trackId } });
  if (!track) throw notFound('That track does not exist.');

  if (favourite) {
    await prisma.favouriteTrack.upsert({
      where: { userId_trackId: { userId, trackId } },
      create: { userId, trackId },
      update: {},
    });
  } else {
    await prisma.favouriteTrack.deleteMany({ where: { userId, trackId } });
  }
  return toView(track as TrackRow, favourite ? new Set([trackId]) : new Set());
}

export async function recordPlay(userId: string, trackId: string): Promise<void> {
  const track = await prisma.audioTrack.findUnique({ where: { id: trackId }, select: { id: true } });
  if (!track) throw notFound('That track does not exist.');
  await prisma.recentTrack.upsert({
    where: { userId_trackId: { userId, trackId } },
    create: { userId, trackId },
    update: { playedAt: new Date() },
  });
  // Keep the recent list short.
  const stale = await prisma.recentTrack.findMany({
    where: { userId },
    orderBy: { playedAt: 'desc' },
    skip: 12,
    select: { id: true },
  });
  if (stale.length > 0) {
    await prisma.recentTrack.deleteMany({ where: { id: { in: stale.map((row) => row.id) } } });
  }
}

export async function listRecent(userId: string, limit = 6): Promise<TrackView[]> {
  const rows = await prisma.recentTrack.findMany({
    where: { userId },
    orderBy: { playedAt: 'desc' },
    take: limit,
    include: { track: true },
  });
  const favouriteRows = await prisma.favouriteTrack.findMany({ where: { userId }, select: { trackId: true } });
  const favourites = new Set(favouriteRows.map((row) => row.trackId));
  return rows.map((row) => toView(row.track as TrackRow, favourites));
}

export async function listFavourites(userId: string): Promise<TrackView[]> {
  const rows = await prisma.favouriteTrack.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: { track: true },
  });
  return rows.map((row) => toView(row.track as TrackRow, new Set([row.trackId])));
}
