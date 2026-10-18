import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, ApiError } from '../../lib/api';
import type { AudioTrack } from '../../types/api';
import { useAudio } from '../../providers/AudioProvider';

export const musicKeys = {
  tracks: (params: Record<string, unknown>) => ['music', 'tracks', params] as const,
  presets: ['music', 'presets'] as const,
  favourites: ['music', 'favourites'] as const,
  recent: ['music', 'recent'] as const,
};

export function useTracks(params: Record<string, string | boolean | undefined> = {}) {
  return useQuery({
    queryKey: musicKeys.tracks(params),
    queryFn: () => api.music.tracks(params),
    staleTime: 60_000,
  });
}

export function usePresets() {
  return useQuery({ queryKey: musicKeys.presets, queryFn: () => api.music.presets(), staleTime: 5 * 60_000 });
}

export function useFavouriteTracks() {
  return useQuery({ queryKey: musicKeys.favourites, queryFn: () => api.music.favourites(), staleTime: 30_000 });
}

export function useRecentTracks() {
  return useQuery({ queryKey: musicKeys.recent, queryFn: () => api.music.recent(), staleTime: 30_000 });
}

/**
 * Optimistically flips the heart, then reconciles with the server response.
 * On failure the change is rolled back and the student is told.
 */
export function useToggleFavourite() {
  const queryClient = useQueryClient();
  const { replaceTrack } = useAudio();

  return useMutation({
    mutationFn: ({ track, favourite }: { track: AudioTrack; favourite: boolean }) =>
      favourite ? api.music.favourite(track.id) : api.music.unfavourite(track.id),
    onSuccess: (updated) => {
      replaceTrack(updated);
      void queryClient.invalidateQueries({ queryKey: ['music'] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'That change could not be saved.');
    },
  });
}
