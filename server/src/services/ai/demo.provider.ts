import type { AIProvider, CompletionRequest, CompletionResult } from './types';

/**
 * LOCAL FALLBACK PROVIDER
 * -----------------------
 * This is not a language model and never pretends to be one. Every response is
 * produced locally by simple deterministic text processing, is clearly labelled
 * as a demo answer in the UI, and always explains that a live AI provider has
 * not been configured.
 *
 * It still does genuinely useful work: key-sentence extraction, flashcard
 * generation, quiz generation and study-plan scaffolding are all real, local
 * transformations of the student's own text.
 */

const DEMO_BANNER =
  '> **Demo mode** - no live AI provider is connected, so this answer was generated locally on the server ' +
  'from your own text. Set `AI_PROVIDER` and `AI_API_KEY` to get model-written explanations.';

const STOP_WORDS = new Set([
  'the','a','an','and','or','but','if','then','than','that','this','these','those','is','are','was','were','be','been',
  'being','of','to','in','on','at','by','for','with','about','as','into','from','it','its','we','you','your','they',
  'their','he','she','his','her','i','me','my','our','us','not','no','do','does','did','so','such','can','could','will',
  'would','should','may','might','must','have','has','had','also','there','here','when','where','which','who','whom',
  'how','why','what','all','any','both','each','more','most','other','some','only','own','same','too','very','just',
]);

function sentencesOf(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 25);
}

function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9à-ÿ\s'-]/gi, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word));
}

function frequencies(words: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  return counts;
}

/** Rank sentences by summed term frequency (a lightweight TF ranking). */
function rankKeySentences(text: string, limit = 6): string[] {
  const sentences = sentencesOf(text);
  if (sentences.length === 0) return [];
  const counts = frequencies(wordsOf(text));
  return sentences
    .map((sentence, index) => {
      const terms = wordsOf(sentence);
      const unique = new Set(terms);
      let score = 0;
      for (const term of unique) score += counts.get(term) ?? 0;
      // Normalise by length so long sentences do not always win, keep original order as a tiebreak.
      return { sentence, index, score: unique.size === 0 ? 0 : score / Math.sqrt(unique.size) };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .sort((a, b) => a.index - b.index)
    .map((entry) => entry.sentence);
}

function keyTerms(text: string, limit = 8): string[] {
  const counts = frequencies(wordsOf(text));
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([term]) => term);
}

function summarise(material: string, subject?: string): string {
  const keySentences = rankKeySentences(material, 7);
  const terms = keyTerms(material, 8);
  if (keySentences.length === 0) {
    return [
      DEMO_BANNER,
      '',
      '### I could not extract readable sentences',
      '',
      'The text you shared is too short or does not contain complete sentences. Try pasting a longer passage, ' +
        'or upload a PDF or TXT file.',
    ].join('\n');
  }

  return [
    DEMO_BANNER,
    '',
    `### Key points${subject ? ` - ${subject}` : ''}`,
    '',
    ...keySentences.map((sentence) => `- ${sentence}`),
    '',
    '### Terms worth checking you understand',
    '',
    terms.map((term) => `\`${term}\``).join(' · '),
    '',
    '### How to use this',
    '',
    '1. Cover the bullet points and try to explain each one out loud in your own words.',
    '2. Anything you cannot explain is your real revision list - not the whole page.',
    '3. Come back tomorrow and try again; recognising beats re-reading.',
  ].join('\n');
}

function flashcards(material: string): string {
  const sentences = rankKeySentences(material, 10);
  const conversions = sentences
    .map((sentence) => {
      const match = sentence.match(/^(.{3,80}?)\s+(?:is|are|means|refers to|describes|occurs when|happens when)\s+(.+)$/i);
      if (match) return `- **Front:** What is ${match[1]!.trim()}?\n  **Back:** ${match[2]!.replace(/\.$/, '')}`;
      const terms = keyTerms(sentence, 1);
      if (terms.length === 0) return null;
      return `- **Front:** Complete and explain: "${sentence.slice(0, 110).replace(/[.!?]$/, '')}…"\n  **Back:** ${sentence}`;
    })
    .filter((entry): entry is string => Boolean(entry));

  if (conversions.length === 0) {
    return [
      DEMO_BANNER,
      '',
      'I could not find definition-like sentences to turn into cards. Try pasting text that contains ' +
        'statements such as "Photosynthesis is …".',
    ].join('\n');
  }

  return [
    DEMO_BANNER,
    '',
    '### Flashcards from your material',
    '',
    conversions.join('\n'),
    '',
    'Use *Save to my library* to keep these as a flashcard set you can reopen later.',
  ].join('\n');
}

function quiz(material: string): string {
  const sentences = rankKeySentences(material, 8);
  const terms = keyTerms(material, 6);
  if (sentences.length === 0 || terms.length === 0) {
    return [DEMO_BANNER, '', 'I need a longer passage with complete sentences to build practice questions.'].join('\n');
  }

  const items = sentences.map((sentence, index) => {
    const term = terms[index % terms.length]!;
    const expression = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    const blanked = sentence.replace(expression, '________');
    return `${index + 1}. ${blanked}\n   **Answer:** ${term}`;
  });

  return [
    DEMO_BANNER,
    '',
    '### Practice questions (fill in the gap)',
    '',
    items.join('\n\n'),
    '',
    'Answer first, then check. Explaining *why* an answer is right is what makes it stick.',
  ].join('\n');
}

function plan(hints: NonNullable<CompletionRequest['hints']>): string {
  const total = 50;
  const subject = hints.subject?.trim() || 'your subject';
  const blocks = [
    { minutes: 5, label: 'Warm-up: re-read your notes for one page only, no highlighting.' },
    { minutes: 20, label: `Focus block: work on one idea in ${subject} - write it out from memory first.` },
    { minutes: 5, label: 'Break: stand up, drink water, look out of a window.' },
    { minutes: 15, label: 'Practice block: attempt questions without looking at your notes.' },
    { minutes: 5, label: 'Close: write down the one thing that still feels unclear.' },
  ];
  return [
    DEMO_BANNER,
    '',
    `### A ${total}-minute plan for ${subject}`,
    '',
    ...blocks.map((block) => `- **${block.minutes} min** - ${block.label}`),
    '',
    'You are in control of this plan: edit it, shorten it, or save it to your study planner and change it there.',
  ].join('\n');
}

function explain(hints: NonNullable<CompletionRequest['hints']>): string {
  const topic = hints.subject?.trim() || 'this topic';
  return [
    DEMO_BANNER,
    '',
    `### Working through ${topic} without a live model`,
    '',
    'I can still help you structure your own explanation. Try these prompts in order, and write your answers down:',
    '',
    '1. **In one sentence** - what is it, without using the word itself?',
    '2. **Why does it exist?** - what problem does it solve?',
    '3. **A concrete example** - make one up from your own life or another subject.',
    '4. **Where it breaks** - what is a case where the idea does *not* apply?',
    '5. **Teach it** - explain it out loud to an empty chair in 60 seconds.',
    '',
    'If any step stalls, paste the part of your lesson that confuses you and I can rank its key sentences for you. ' +
      'Add `AI_PROVIDER` and `AI_API_KEY` to get a full model-written explanation.',
  ].join('\n');
}

function general(hints: NonNullable<CompletionRequest['hints']>, prompt: string): string {
  return [
    DEMO_BANNER,
    '',
    '### What I can do right now, locally',
    '',
    `You wrote: _"${prompt.slice(0, 200)}"_`,
    '',
    'Without a live model I can still do real work on text you give me:',
    '',
    '- **Summarise my lesson** - paste your notes and I will rank the key sentences.',
    '- **Create flashcards** - I will turn definitions into front/back cards.',
    '- **Quiz me** - I will build fill-in-the-gap questions with answers.',
    '- **Make a study plan** - I will lay out a timed block plan you can save and edit.',
    '',
    '### A technique worth trying today',
    '',
    'Close your notes and write down everything you remember on a blank page. Then open your notes and, in a ' +
      'different colour, add only what you missed. What you missed is your actual revision list - everything else ' +
      'you already know, and re-reading it would have wasted the hour.',
    '',
    hints.level ? `Tuned for: **${hints.level}** level.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

const MODE_BUILDERS: Record<string, (hints: NonNullable<CompletionRequest['hints']>, prompt: string) => string> = {
  summarise: (hints) => summarise(hints.material ?? '', hints.subject),
  summary: (hints) => summarise(hints.material ?? '', hints.subject),
  flashcards: (hints) => flashcards(hints.material ?? ''),
  quiz: (hints) => quiz(hints.material ?? ''),
  plan: (hints) => plan(hints),
  explain: (hints) => explain(hints),
  revise: (hints) => explain(hints),
};

function buildAnswer(request: CompletionRequest): string {
  const hints = request.hints ?? {};
  const lastUser = [...request.messages].reverse().find((message) => message.role === 'user');
  const prompt = lastUser?.content ?? '';
  // If a mode is set but no separate material was supplied, use the message text.
  const withMaterial = { ...hints, material: hints.material?.trim() || prompt };
  const builder = hints.mode ? MODE_BUILDERS[hints.mode] : undefined;
  return builder ? builder(withMaterial, prompt) : general(hints, prompt);
}

export class DemoProvider implements AIProvider {
  readonly id = 'demo';
  readonly label = 'Local study helpers (demo mode)';
  readonly isDemo = true;
  readonly model = 'mindmate-local';

  isConfigured(): boolean {
    return true;
  }

  setupHint(): string {
    return (
      'Set AI_PROVIDER (openai | anthropic | openai-compatible) and AI_API_KEY in your .env file ' +
      'to connect a live model. Until then MindMate answers with local, clearly-labelled study helpers.'
    );
  }

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const content = buildAnswer(request);
    return { content, model: this.model, provider: this.id, isDemo: true };
  }

  async *stream(request: CompletionRequest): AsyncGenerator<string, CompletionResult, void> {
    const content = buildAnswer(request);
    // Stream word by word so the UI behaves like a normal provider without faking tokens.
    const chunks = content.match(/\S+\s*/g) ?? [content];
    for (const chunk of chunks) {
      if (request.signal?.aborted) break;
      yield chunk;
    }
    return { content, model: this.model, provider: this.id, isDemo: true };
  }
}
