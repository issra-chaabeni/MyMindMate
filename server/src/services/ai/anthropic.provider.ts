import { friendlyAiError, sseEvents, withTimeout } from './sse';
import type { AIProvider, CompletionRequest, CompletionResult } from './types';

interface AnthropicEvent {
  type?: string;
  delta?: { text?: string; stop_reason?: string };
  message?: { usage?: { input_tokens?: number; output_tokens?: number } };
  usage?: { input_tokens?: number; output_tokens?: number };
  error?: { message?: string };
}

export class AnthropicProvider implements AIProvider {
  readonly id = 'anthropic';
  readonly label = 'Anthropic Claude';
  readonly isDemo = false;
  readonly model: string;
  private readonly apiKey: string;
  private readonly maxOutputTokens: number;
  private readonly baseUrl = 'https://api.anthropic.com/v1/messages';

  constructor(config: { apiKey: string; model: string; maxOutputTokens?: number }) {
    this.apiKey = config.apiKey;
    this.model = config.model;
    this.maxOutputTokens = config.maxOutputTokens ?? 1200;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0 && this.model.length > 0;
  }

  setupHint(): string {
    return 'Set AI_PROVIDER=anthropic and AI_API_KEY (optionally AI_MODEL, e.g. claude-3-5-haiku-latest) in your .env file.';
  }

  private payload(request: CompletionRequest, stream: boolean) {
    // Anthropic takes the system prompt as a top-level field.
    const system = request.messages
      .filter((message) => message.role === 'system')
      .map((message) => message.content)
      .join('\n\n');
    const messages = request.messages
      .filter((message) => message.role !== 'system')
      .map((message) => ({ role: message.role, content: message.content }));

    return JSON.stringify({
      model: this.model,
      system: system || undefined,
      messages,
      max_tokens: request.maxTokens ?? this.maxOutputTokens,
      temperature: request.temperature ?? 0.4,
      stream,
    });
  }

  private async call(request: CompletionRequest, stream: boolean): Promise<Response> {
    const response = await fetch(this.baseUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: this.payload(request, stream),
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
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const content = (payload.content ?? [])
      .filter((block) => block.type === 'text')
      .map((block) => block.text ?? '')
      .join('')
      .trim();
    if (!content) throw new Error('The AI provider returned an empty response. Please try again.');
    return {
      content,
      model: this.model,
      provider: this.id,
      isDemo: false,
      usage: { promptTokens: payload.usage?.input_tokens, completionTokens: payload.usage?.output_tokens },
    };
  }

  async *stream(request: CompletionRequest): AsyncGenerator<string, CompletionResult, void> {
    const response = await this.call(request, true);
    if (!response.body) throw new Error('The AI provider did not return a stream.');

    let content = '';
    let promptTokens: number | undefined;
    let completionTokens: number | undefined;

    for await (const data of sseEvents(response.body)) {
      let event: AnthropicEvent;
      try {
        event = JSON.parse(data) as AnthropicEvent;
      } catch {
        continue;
      }
      if (event.type === 'error') throw new Error(event.error?.message ?? 'The AI provider reported an error.');
      if (event.type === 'message_start') promptTokens = event.message?.usage?.input_tokens;
      if (event.type === 'content_block_delta' && event.delta?.text) {
        content += event.delta.text;
        yield event.delta.text;
      }
      if (event.type === 'message_delta' && event.usage) completionTokens = event.usage.output_tokens;
      if (event.type === 'message_stop') break;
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
