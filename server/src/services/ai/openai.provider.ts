import { friendlyAiError, sseEvents, withTimeout } from './sse';
import type { AIProvider, CompletionRequest, CompletionResult } from './types';

export interface OpenAICompatibleConfig {
  id: string;
  label: string;
  apiKey: string;
  model: string;
  /** Defaults to the OpenAI public API; override for Ollama / Groq / OpenRouter. */
  baseUrl?: string;
  maxOutputTokens?: number;
}

interface ChatCompletionChunk {
  choices?: Array<{ delta?: { content?: string }; finish_reason?: string | null }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

/**
 * Works with the OpenAI API and with any server that implements the same
 * `/chat/completions` contract (Ollama, Groq, OpenRouter, vLLM, LM Studio...).
 */
export class OpenAICompatibleProvider implements AIProvider {
  readonly isDemo = false;
  readonly id: string;
  readonly label: string;
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly maxOutputTokens: number;

  constructor(config: OpenAICompatibleConfig) {
    this.id = config.id;
    this.label = config.label;
    this.model = config.model;
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    this.maxOutputTokens = config.maxOutputTokens ?? 1200;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0 && this.model.length > 0;
  }

  setupHint(): string {
    return (
      'Set AI_PROVIDER=openai and AI_API_KEY (plus AI_MODEL if you want a model other than gpt-4o-mini) ' +
      'in your .env file. For a local model set AI_PROVIDER=openai-compatible and AI_BASE_URL, ' +
      'for example http://127.0.0.1:11434/v1 for Ollama.'
    );
  }

  private body(request: CompletionRequest, stream: boolean) {
    return JSON.stringify({
      model: this.model,
      messages: request.messages.map((message) => ({ role: message.role, content: message.content })),
      temperature: request.temperature ?? 0.4,
      max_tokens: request.maxTokens ?? this.maxOutputTokens,
      stream,
      ...(stream ? { stream_options: { include_usage: true } } : {}),
    });
  }

  private async call(request: CompletionRequest, stream: boolean): Promise<Response> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.apiKey}`,
      },
      body: this.body(request, stream),
      signal: withTimeout(request.signal, 90_000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw Object.assign(new Error(friendlyAiError(response.status, detail)), { status: response.status });
    }
    return response;
  }

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const response = await this.call(request, false);
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const content = payload.choices?.[0]?.message?.content?.trim() ?? '';
    if (!content) throw new Error('The AI provider returned an empty response. Please try again.');
    return {
      content,
      model: this.model,
      provider: this.id,
      isDemo: false,
      usage: { promptTokens: payload.usage?.prompt_tokens, completionTokens: payload.usage?.completion_tokens },
    };
  }

  async *stream(request: CompletionRequest): AsyncGenerator<string, CompletionResult, void> {
    const response = await this.call(request, true);
    if (!response.body) throw new Error('The AI provider did not return a stream.');

    let content = '';
    let promptTokens: number | undefined;
    let completionTokens: number | undefined;

    for await (const data of sseEvents(response.body)) {
      if (data === '[DONE]') break;
      let parsed: ChatCompletionChunk;
      try {
        parsed = JSON.parse(data) as ChatCompletionChunk;
      } catch {
        continue;
      }
      const delta = parsed.choices?.[0]?.delta?.content;
      if (delta) {
        content += delta;
        yield delta;
      }
      if (parsed.usage) {
        promptTokens = parsed.usage.prompt_tokens;
        completionTokens = parsed.usage.completion_tokens;
      }
    }

    if (!content.trim()) throw new Error('The AI provider returned an empty response. Please try again.');
    return {
      content: content.trim(),
      model: this.model,
      provider: this.id,
      isDemo: false,
      usage: { promptTokens, completionTokens },
    };
  }
}
