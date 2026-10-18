/** Iterates `data:` payloads from an SSE response body. */
export async function* sseEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<string, void, void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // SSE frames are separated by a blank line.
      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const dataLines = frame
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart());
        if (dataLines.length > 0) yield dataLines.join('\n');
        boundary = buffer.indexOf('\n\n');
      }
    }
    const remainder = buffer.trim();
    if (remainder.startsWith('data:')) yield remainder.slice(5).trimStart();
  } finally {
    reader.releaseLock?.();
  }
}

/** Combines a user abort signal with a hard timeout. */
export function withTimeout(signal: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!signal) return timeout;
  return AbortSignal.any([signal, timeout]);
}

export function friendlyAiError(status: number, detail: string): string {
  if (status === 401 || status === 403) {
    return 'The AI provider rejected the API key. Check AI_API_KEY in your .env file.';
  }
  if (status === 404) {
    return 'The AI provider could not find that model. Check AI_MODEL in your .env file.';
  }
  if (status === 429) {
    return 'The AI provider is rate limiting this key. Wait a moment and try again.';
  }
  if (status >= 500) {
    return 'The AI provider is having trouble right now. Please try again shortly.';
  }
  return `The AI provider returned an error (${status}). ${detail.slice(0, 200)}`.trim();
}
