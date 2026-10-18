import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, ApiError } from '../../lib/api';
import type { AIMessage, MaterialType } from '../../types/api';

export const aiKeys = {
  status: ['ai', 'status'] as const,
  modes: ['ai', 'modes'] as const,
  conversations: ['ai', 'conversations'] as const,
  conversation: (id: string) => ['ai', 'conversation', id] as const,
};

export function useAssistantStatus() {
  return useQuery({ queryKey: aiKeys.modes, queryFn: () => api.ai.modes(), staleTime: 5 * 60_000 });
}

export function useConversations() {
  return useQuery({
    queryKey: aiKeys.conversations,
    queryFn: () => api.ai.conversations({ limit: 60 }),
    staleTime: 15_000,
  });
}

export function useConversation(id: string | null) {
  return useQuery({
    queryKey: aiKeys.conversation(id ?? 'none'),
    queryFn: () => api.ai.conversation(id!),
    enabled: Boolean(id),
    staleTime: 5_000,
  });
}

/** Saves an assistant answer, flashcard set or quiz into the personal library. */
export function useSaveMaterial() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      type: MaterialType;
      title: string;
      content: string;
      subject?: string;
      tags?: string[];
      data?: unknown;
    }) => api.saved.create(input),
    onSuccess: (material) => {
      toast.success(`Saved “${material.title}” to your library.`);
      void queryClient.invalidateQueries({ queryKey: ['saved'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'That item could not be saved. Your text is still here.'),
  });
}

export function describeMessages(messages: AIMessage[]) {
  return messages.filter((message) => message.content.trim().length > 0);
}
