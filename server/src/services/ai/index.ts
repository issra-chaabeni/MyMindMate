import { env } from '../../config/env';
import { logger } from '../../lib/logger';
import { AnthropicProvider } from './anthropic.provider';
import { DemoProvider } from './demo.provider';
import { OpenAICompatibleProvider } from './openai.provider';
import { buildSystemPrompt, buildUserContent, findMode, type PromptContext } from './prompts';
import type { AIProvider, ChatMessage, CompletionRequest, CompletionResult } from './types';

export { STUDY_MODES, findMode } from './prompts';
export type { AIProvider, CompletionResult } from './types';

/**
 * Provider selection happens in exactly one place, driven by environment
 * variables. Swapping providers never requires touching feature code.
 */
let cached: AIProvider | undefined;

export function getAIProvider(): AIProvider {
  if (cached) return cached;
  const { provider, apiKey, model, baseUrl, maxOutputTokens } = env.ai;

  switch (provider) {
    case 'openai':
      cached = new OpenAICompatibleProvider({
        id: 'openai',
        label: 'OpenAI',
        apiKey,
        model,
        baseUrl: baseUrl || undefined,
        maxOutputTokens,
      });
      break;
    case 'anthropic':
      cached = new AnthropicProvider({ apiKey, model, maxOutputTokens });
      break;
    case 'openai-compatible':
      cached = new OpenAICompatibleProvider({
        id: 'openai-compatible',
        label: 'OpenAI-compatible endpoint',
        apiKey: apiKey || 'not-required',
        model,
        baseUrl: baseUrl || undefined,
        maxOutputTokens,
      });
      break;
    default:
      cached = new DemoProvider();
  }

  logger.info('AI provider selected', { provider: cached.id, model: cached.model, live: !cached.isDemo });
  return cached;
}

/** Never instantiate a half-configured provider as if it worked. */
export function aiReadiness() {
  const provider = getAIProvider();
  return {
    provider: provider.id,
    label: provider.label,
    model: provider.model,
    /** True when answers come from a real model. */
    live: !provider.isDemo && provider.isConfigured(),
    /** True when the chosen provider is usable at all. */
    usable: provider.isDemo || provider.isConfigured(),
    isDemo: provider.isDemo,
    setupHint: provider.setupHint(),
  };
}

export interface AssistantContext {
  name: string;
  level?: string | null;
  subjects?: string[];
  style?: string | null;
  language?: string | null;
}

export interface BuildRequestInput {
  history: ChatMessage[];
  context: AssistantContext;
  prompt: string;
  material?: string | null;
  modeId?: string | null;
  subject?: string | null;
}

/**
 * Builds the request with a bounded history. Only the recent turns of the
 * *current* conversation are sent - never the student's whole account.
 */
export function buildCompletionRequest(input: BuildRequestInput): CompletionRequest {
  const mode = findMode(input.modeId);
  const promptContext: PromptContext = {
    name: input.context.name,
    level: input.context.level,
    subjects: input.context.subjects,
    style: input.context.style,
    language: input.context.language,
    mode,
    hasMaterial: Boolean(input.material?.trim()),
  };

  const system: ChatMessage = { role: 'system', content: buildSystemPrompt(promptContext) };

  const history = input.history
    .filter((message) => message.role !== 'system')
    .slice(-env.ai.maxHistoryMessages)
    .map((message) => ({ role: message.role, content: message.content.slice(0, 8_000) }));

  const user: ChatMessage = {
    role: 'user',
    content: buildUserContent({ prompt: input.prompt, material: input.material, hints: { mode: mode?.id } }),
  };

  return {
    messages: [system, ...history, user],
    hints: {
      mode: mode?.id,
      subject: input.subject ?? input.context.subjects?.[0],
      level: input.context.level ?? undefined,
      language: input.context.language ?? 'en',
      material: input.material ?? undefined,
    },
  };
}

export async function runCompletion(request: CompletionRequest): Promise<CompletionResult> {
  const provider = getAIProvider();
  if (provider.isDemo === false && !provider.isConfigured()) {
    throw Object.assign(new Error(provider.setupHint()), { status: 503 });
  }
  return provider.complete(request);
}

export function streamCompletion(request: CompletionRequest): AsyncGenerator<string, CompletionResult, void> {
  const provider = getAIProvider();
  if (provider.isDemo === false && !provider.isConfigured()) {
    throw Object.assign(new Error(provider.setupHint()), { status: 503 });
  }
  return provider.stream(request);
}
