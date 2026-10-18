import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, sendData } from '../lib/errors';
import { requireAuth } from '../middleware/auth';
import { idParam, validate } from '../middleware/validate';
import {
  FOCUS_PRESETS,
  getTrack,
  listFavourites,
  listRecent,
  listTracks,
  resolvePreset,
  toggleFavourite,
  recordPlay,
} from '../services/audio.service';
import { body, params, query } from '../types/http';

export const musicRouter = Router();
musicRouter.use(requireAuth);

const listSchema = z.object({
  category: z.string().trim().max(60).optional(),
  search: z.string().trim().max(120).optional(),
  favouritesOnly: z.coerce.boolean().optional(),
});

musicRouter.get(
  '/tracks',
  validate({ query: listSchema }),
  asyncHandler(async (req, res) => {
    const input = query<z.infer<typeof listSchema>>(req);
    const result = await listTracks({ userId: req.auth!.user.id, ...input });
    return sendData(res, result);
  }),
);

musicRouter.get(
  '/presets',
  asyncHandler(async (_req, res) =>
    sendData(res, {
      presets: FOCUS_PRESETS.map((preset) => ({
        id: preset.id,
        label: preset.label,
        description: preset.description,
        stopAudio: Boolean(preset.stopAudio),
      })),
    }),
  ),
);

musicRouter.get(
  '/presets/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const result = await resolvePreset(params<{ id: string }>(req).id);
    return sendData(res, result);
  }),
);

musicRouter.get(
  '/tracks/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => sendData(res, await getTrack(req.auth!.user.id, params<{ id: string }>(req).id))),
);

musicRouter.get(
  '/favourites',
  asyncHandler(async (req, res) => sendData(res, { items: await listFavourites(req.auth!.user.id) })),
);

const favouriteSchema = z.object({ trackId: z.string().min(1).max(64) });

musicRouter.post(
  '/favourites',
  validate({ body: favouriteSchema }),
  asyncHandler(async (req, res) => {
    const { trackId } = body<z.infer<typeof favouriteSchema>>(req);
    return sendData(res, await toggleFavourite(req.auth!.user.id, trackId, true), 201);
  }),
);

/**
 * `:id` here is the *track* id. Favourites are a (user, track) pair, so the
 * track id identifies the record unambiguously - the pair is enforced by a
 * unique constraint and the user id always comes from the session.
 */
musicRouter.delete(
  '/favourites/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const trackId = params<{ id: string }>(req).id;
    return sendData(res, await toggleFavourite(req.auth!.user.id, trackId, false));
  }),
);

musicRouter.get(
  '/recent',
  asyncHandler(async (req, res) => sendData(res, { items: await listRecent(req.auth!.user.id) })),
);

const playSchema = z.object({ trackId: z.string().min(1).max(64) });

musicRouter.post(
  '/plays',
  validate({ body: playSchema }),
  asyncHandler(async (req, res) => {
    const { trackId } = body<z.infer<typeof playSchema>>(req);
    await recordPlay(req.auth!.user.id, trackId);
    return sendData(res, { recorded: true });
  }),
);

/**
 * Metadata about where audio comes from, so the UI can be honest with students
 * about what needs a file on disk and what needs an internet connection.
 */
musicRouter.get(
  '/info',
  asyncHandler(async (_req, res) =>
    sendData(res, {
      bundledDirectory: 'client/public/audio',
      localNote: 'Bundled soundscapes are generated tones and noise loops shipped with the app - no internet needed.',
      remoteNote: 'Tracks marked as remote are streamed from an external URL and do need a connection.',
      missingNote: 'A track whose file is missing is shown as unavailable. Nothing is faked.',
      requiredFormats: ['wav', 'mp3', 'ogg'],
    }),
  ),
);
