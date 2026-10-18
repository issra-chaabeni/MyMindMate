import type { AIMessage } from '../types/api';
import { API_URL, ApiError } from './api';

export interface StreamHandlers {
  /** Called for each text fragment as it arrives. */
  onDelta: (text: string, accumulated: string) => void;
  /** Called once with the saved assistant message. */
  onDone: (message: AIMessage) => void;
  /** Called when the server reports a failure mid-stream. */
  onFailed: (message: string) => void;
}

export interface StreamInput {
  conversationId: string;
  content: string;
  material?: string;
  mode?: string;
  subject?: string;
  regenerate?: boolean;
}

/**
 * Streams a reply as Server-Sent Events.
 *
 * The request is a normal credentialed fetch (not EventSource) because it needs
 * a POST body and cookies. If the *response* cannot even start - for example a
 * 401 or a 503 - the failure is thrown so the caller can show a real error
 * rather than a half-empty bubble.
 */
export async function streamAssistantMessage(
  input: StreamInput,
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<{ aborted: boolean }> {
  const response = await fetch(`${API_URL}/api/ai/conversations/${input.conversationId}/messages`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
    body: JSON.stringify({ ...input, stream: true }),
    signal,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      payload?.error ?? { code: 'HTTP_ERROR', message: `The assistant could not start a reply (${response.status}).` },
    );
  }
  if (!response.body) {
    throw new ApiError(500, { code: 'NO_STREAM', message: 'The assistant did not return a stream.' });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';
  let finished = false;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);

        const eventLine = frame.split('\n').find((line) => line.startsWith('event:'));
        const dataLine = frame.split('\n').find((line) => line.startsWith('data:'));
        const event = eventLine?.slice(6).trim();
        const raw = dataLine?.slice(5).trim();

        if (event && raw) {
          const parsed = JSON.parse(raw) as { text?: string; message?: AIMessage; error?: string };
          if (event === 'delta' && parsed.text) {
            accumulated += parsed.text;
            handlers.onDelta(parsed.text, accumulated);
          } else if (event === 'done' && parsed.message) {
            finished = true;
            handlers.onDone(parsed.message);
          } else if (event === 'failed') {
            finished = true;
            handlers.onFailed(parsed.error ?? 'The assistant could not finish that answer.');
          }
        }
        boundary = buffer.indexOf('\n\n');
      }
    }
  } catch (error) {
    if (signal?.aborted) return { aborted: true };
    throw error;
  } finally {
    reader.releaseLock?.();
  }

  if (!finished && !signal?.aborted && accumulated.length === 0) {
    handlers.onFailed('The connection closed before the assistant answered. Please try again.');
  }
  return { aborted: Boolean(signal?.aborted) };
}
