export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

/**
 * Structured context for the request. Live providers receive the same values
 * rendered into the system prompt; the local fallback reads them directly to
 * build an honest, non-model answer.
 */
export interface RequestHints {
  mode?: string;
  subject?: string;
  level?: string;
  language?: string;
  /** Untrusted study material (pasted text or an extracted document). */
  material?: string;
  /** Preferred explanation style chosen by the student. */
  style?: string;
}

export interface CompletionRequest {
  messages: ChatMessage[];
  hints?: RequestHints;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface CompletionResult {
  content: string;
  model: string;
  provider: string;
  /** True when the answer came from the local fallback, never a live model. */
  isDemo: boolean;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
  };
}

export interface StreamChunk {
  delta: string;
}

/**
 * Every provider implements the same two methods. `stream` yields text deltas
 * and returns the full result, so callers can persist exactly what was shown.
 */
export interface AIProvider {
  readonly id: string;
  readonly label: string;
  /** True when this provider does not call a real model. */
  readonly isDemo: boolean;
  readonly model: string;
  isConfigured(): boolean;
  /** Human-readable setup instructions when `isConfigured()` is false. */
  setupHint(): string;
  complete(request: CompletionRequest): Promise<CompletionResult>;
  stream(request: CompletionRequest): AsyncGenerator<string, CompletionResult, void>;
}
