import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileUp,
  Loader2,
  MessageSquarePlus,
  Pencil,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Markdown, parseFlashcards, parseQuestions } from '../../lib/markdown';
import { Badge, Card, EmptyState } from '../../components/ui/card';
import { Button, IconButton } from '../../components/ui/button';
import { SegmentedControl } from '../../components/ui/controls';
import { TextArea } from '../../components/ui/field';
import { Alert, ErrorState, Spinner } from '../../components/ui/feedback';
import { ConfirmDialog, Menu, Modal } from '../../components/ui/overlay';
import { PageHeader } from '../../components/layout/AppShell';
import { api, ApiError } from '../../lib/api';
import { streamAssistantMessage } from '../../lib/stream';
import { formatRelative, cn } from '../../lib/utils';
import { useAuth } from '../../providers/AuthProvider';
import type { AIMessage, StudyMode, UploadResult } from '../../types/api';
import { useConversation, useConversations, useAssistantStatus, useSaveMaterial } from './useAssistant';

const MODE_ICONS: Record<string, string> = {
  explain: 'Explain',
  summarise: 'Summarise',
  flashcards: 'Flashcards',
  quiz: 'Quiz',
  revise: 'Revise',
  plan: 'Study plan',
  mistake: 'Mistake',
  organise: 'Organise',
};

export function AssistantPage() {
  const { user, config } = useAuth();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const status = useAssistantStatus();
  const conversations = useConversations();
  const saveMaterial = useSaveMaterial();

  const conversationId = params.get('c');
  const initialMode = params.get('mode') ?? 'explain';

  const conversation = useConversation(conversationId);

  const [modeId, setModeId] = useState(initialMode);
  const [input, setInput] = useState('');
  const [material, setMaterial] = useState<string | null>(null);
  const [upload, setUpload] = useState<UploadResult | null>(null);
  const [uploading, setUploading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [studySet, setStudySet] = useState<{ kind: 'flashcards' | 'quiz'; content: string } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const modes: StudyMode[] = status.data?.modes ?? [];
  const activeMode = modes.find((entry) => entry.id === modeId);
  const messages = conversation.data?.messages ?? [];

  useEffect(() => {
    setModeId(initialMode);
  }, [initialMode]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [messages.length, streamingText]);

  /** Creates a conversation on demand, so "new chat" costs nothing until used. */
  const ensureConversation = async (): Promise<string> => {
    if (conversationId) return conversationId;
    const created = await api.ai.createConversation({ mode: modeId, subject: user?.subjects?.[0] });
    setParams({ c: created.id, mode: modeId }, { replace: true });
    void queryClient.invalidateQueries({ queryKey: ['ai', 'conversations'] });
    return created.id;
  };

  const send = async (options?: { regenerate?: boolean; overrideContent?: string }) => {
    const content = (options?.overrideContent ?? input).trim();
    if (!content && !material) {
      toast.error('Write a question, or attach some study material first.');
      return;
    }

    setSending(true);
    setSendError(null);
    setStreamingText('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const id = await ensureConversation();
      const sentContent = content || '(study material attached)';
      setInput('');

      // Optimistically show the student's own message straight away.
      queryClient.setQueryData(
        ['ai', 'conversation', id],
        (existing: { conversation: unknown; messages: AIMessage[] } | undefined) =>
          existing
            ? {
                ...existing,
                messages: [
                  ...existing.messages,
                  {
                    id: `pending-${Date.now()}`,
                    conversationId: id,
                    role: 'user' as const,
                    content: sentContent,
                    provider: null,
                    model: null,
                    tokenCount: null,
                    isDemo: false,
                    error: null,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            : existing,
      );

      await streamAssistantMessage(
        {
          conversationId: id,
          content,
          material: material ?? undefined,
          mode: modeId,
          subject: user?.subjects?.[0],
          regenerate: options?.regenerate,
        },
        {
          onDelta: (_chunk, accumulated) => setStreamingText(accumulated),
          onDone: () => {
            setStreamingText('');
            void queryClient.invalidateQueries({ queryKey: ['ai', 'conversation', id] });
            void queryClient.invalidateQueries({ queryKey: ['ai', 'conversations'] });
          },
          onFailed: (message) => {
            setStreamingText('');
            setSendError(message);
            void queryClient.invalidateQueries({ queryKey: ['ai', 'conversation', id] });
          },
        },
        controller.signal,
      );
      // Material is consumed once sent, so a follow-up starts clean.
      setMaterial(null);
      setUpload(null);
    } catch (error) {
      setStreamingText('');
      const message =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'The assistant could not answer that.';
      setSendError(message);
      // Never lose what the student wrote.
      setInput(content);
    } finally {
      setSending(false);
      abortRef.current = null;
    }
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
    setStreamingText('');
    toast.info('Stopped. What arrived so far is kept in the conversation.');
    void queryClient.invalidateQueries({ queryKey: ['ai', 'conversation', conversationId ?? 'none'] });
  };

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const result = await api.ai.upload(file);
      if (!result.ok) {
        setUpload(result);
        setMaterial(null);
        toast.error(result.reason ?? 'That document could not be read.');
        return;
      }
      setUpload(result);
      setMaterial(result.text ?? null);
      toast.success(`Read ${result.characters?.toLocaleString()} characters from ${result.filename}.`);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'That file could not be uploaded.';
      toast.error(message);
      setUpload({ ok: false, reason: message, filename: file.name });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const startNewChat = () => {
    setParams({ mode: modeId }, { replace: true });
    setInput('');
    setMaterial(null);
    setUpload(null);
    setSendError(null);
    setMobileListOpen(false);
  };

  const rename = async () => {
    if (!conversationId) return;
    try {
      await api.ai.updateConversation(conversationId, { title: renameValue.trim() });
      setRenaming(false);
      void queryClient.invalidateQueries({ queryKey: ['ai'] });
      toast.success('Conversation renamed.');
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'That rename did not save.');
    }
  };

  const removeConversation = async () => {
    if (!conversationId) return;
    await api.ai.deleteConversation(conversationId);
    queryClient.removeQueries({ queryKey: ['ai', 'conversation', conversationId] });
    void queryClient.invalidateQueries({ queryKey: ['ai', 'conversations'] });
    startNewChat();
    toast.success('Conversation deleted.');
  };

  const lastAssistant = [...messages].reverse().find((message) => message.role === 'assistant' && message.content);
  const flashcards = useMemo(() => (lastAssistant ? parseFlashcards(lastAssistant.content) : []), [lastAssistant]);
  const quizQuestions = useMemo(() => (lastAssistant ? parseQuestions(lastAssistant.content) : []), [lastAssistant]);

  return (
    <>
      <PageHeader
        eyebrow="Study assistant"
        title="AI study assistant"
        description="Ask for an explanation, a summary, a flashcard set or a quiz. Everything adapts to your level, and the assistant will say when it is unsure."
        action={
          <>
            <Button variant="outline" size="sm" onClick={startNewChat} icon={<MessageSquarePlus aria-hidden className="size-4" />}>
              New chat
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="lg:hidden"
              onClick={() => setMobileListOpen(true)}
              aria-label="Show conversations"
            >
              History
            </Button>
          </>
        }
      />

      {status.data && !status.data.status.live ? (
        <Alert tone="accent" title="Demo mode — no live model connected" className="mb-5">
          Answers are generated locally on the server from your own text, using simple text processing. They are genuinely
          useful for ranking key sentences, building flashcards and planning revision, but they are not written by a
          language model. Set <code>AI_PROVIDER</code> and <code>AI_API_KEY</code> to connect a real provider.
        </Alert>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
        {/* ------------------------------------------------------- Conversation list */}
        <aside className="hidden lg:block">
          <ConversationList
            conversations={conversations}
            activeId={conversationId}
            onSelect={(id) => setParams({ c: id, mode: modeId }, { replace: true })}
          />
        </aside>

        <Modal
          open={mobileListOpen}
          onOpenChange={setMobileListOpen}
          title="Your conversations"
          description="Saved on your account. Only you can see them."
        >
          <ConversationList
            conversations={conversations}
            activeId={conversationId}
            onSelect={(id) => {
              setParams({ c: id, mode: modeId }, { replace: true });
              setMobileListOpen(false);
            }}
          />
        </Modal>

        {/* ------------------------------------------------------------------- Chat */}
        <Card padding="none" className="flex min-h-[36rem] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-semibold text-ink">
                {conversation.data?.conversation.title ?? 'New conversation'}
              </h2>
              <p className="text-xs text-subtle">
                {activeMode
                  ? `${activeMode.label} · answers use your level (${user?.educationLevel?.replace('_', ' ') ?? 'not set'})`
                  : 'Choose a study mode below'}
              </p>
            </div>
            {conversationId ? (
              <div className="flex items-center gap-1.5">
                <IconButton
                  label="Rename conversation"
                  onClick={() => {
                    setRenameValue(conversation.data?.conversation.title ?? '');
                    setRenaming(true);
                  }}
                >
                  <Pencil aria-hidden className="size-4" />
                </IconButton>
                <IconButton label="Delete conversation" onClick={() => setConfirmDelete(true)}>
                  <Trash2 aria-hidden className="size-4" />
                </IconButton>
              </div>
            ) : null}
          </div>

          {/* Mode picker */}
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <div className="flex flex-wrap gap-1.5">
              {modes.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    setModeId(mode.id);
                    setParams(
                      { ...(conversationId ? { c: conversationId } : {}), mode: mode.id },
                      { replace: true },
                    );
                  }}
                  aria-pressed={mode.id === modeId}
                  title={mode.description}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                    mode.id === modeId
                      ? 'border-primary-soft bg-primary-quiet text-ink'
                      : 'border-line-strong text-muted hover:border-primary-soft hover:text-ink',
                  )}
                >
                  {MODE_ICONS[mode.id] ?? mode.label}
                </button>
              ))}
            </div>
            {activeMode ? <p className="mt-2 text-xs text-subtle">{activeMode.description}</p> : null}
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5">
            {conversation.isLoading ? (
              <Spinner label="Loading this conversation…" />
            ) : messages.length === 0 && !streamingText ? (
              <EmptyState
                tone="quiet"
                icon={<Sparkles className="size-5" />}
                title="Ask your first question"
                description={
                  activeMode?.usesMaterial
                    ? 'Paste your notes below, or upload a PDF or TXT file, and the assistant will work from your own material.'
                    : 'Try asking it to explain something you half-understand, or to plan revision for the time you actually have.'
                }
              />
            ) : (
              <>
                {messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    userName={user?.name ?? 'You'}
                    onRegenerate={
                      message.role === 'assistant' && message.id === lastAssistant?.id
                        ? () => void send({ regenerate: true, overrideContent: lastUserContent(messages) })
                        : undefined
                    }
                    onSave={() =>
                      saveMaterial.mutate({
                        type: 'response',
                        title: firstLine(message.content) || 'Saved answer',
                        content: message.content,
                        subject: user?.subjects?.[0],
                        tags: modeId ? [modeId] : [],
                      })
                    }
                    onDelete={async () => {
                      await api.ai.deleteMessage(message.id);
                      void queryClient.invalidateQueries({ queryKey: ['ai', 'conversation', conversationId ?? 'none'] });
                    }}
                  />
                ))}
                {streamingText ? (
                  <div className="rounded-card border border-line bg-surface-2 px-4 py-3">
                    <div className="mb-2 flex items-center gap-2 text-xs text-subtle">
                      <Loader2 aria-hidden className="size-3.5 animate-spin" />
                      writing…
                    </div>
                    <Markdown content={streamingText} />
                  </div>
                ) : null}
              </>
            )}
            <div ref={endRef} />
          </div>

          {/* Structured study set from the latest answer */}
          {(flashcards.length > 0 || quizQuestions.length > 0) && !streamingText ? (
            <div className="border-t border-line px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-2">
                {flashcards.length > 0 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setStudySet({ kind: 'flashcards', content: lastAssistant!.content })}
                  >
                    Study {flashcards.length} flashcard{flashcards.length === 1 ? '' : 's'}
                  </Button>
                ) : null}
                {quizQuestions.length > 0 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setStudySet({ kind: 'quiz', content: lastAssistant!.content })}
                  >
                    Answer {quizQuestions.length} question{quizQuestions.length === 1 ? '' : 's'}
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Bookmark aria-hidden className="size-4" />}
                  loading={saveMaterial.isPending}
                  onClick={() =>
                    saveMaterial.mutate({
                      type: flashcards.length > 0 ? 'flashcards' : 'quiz',
                      title: firstLine(lastAssistant!.content) || 'Study set',
                      content: lastAssistant!.content,
                      subject: user?.subjects?.[0],
                      data:
                        flashcards.length > 0
                          ? { cards: flashcards }
                          : { questions: quizQuestions.map((entry) => ({ question: entry.question, answer: entry.answer })) },
                    })
                  }
                >
                  Save set to library
                </Button>
              </div>
            </div>
          ) : null}

          {/* Composer */}
          <div className="border-t border-line px-4 py-4 sm:px-5">
            {sendError ? (
              <Alert
                tone="danger"
                title="The assistant could not answer"
                className="mb-3"
                role="alert"
                action={
                  <Button size="sm" variant="outline" onClick={() => void send({ regenerate: true })}>
                    Retry
                  </Button>
                }
              >
                {sendError}
              </Alert>
            ) : null}

            {upload ? (
              <div className="mb-3">
                {upload.ok ? (
                  <Alert
                    tone="success"
                    title={`${upload.filename} attached`}
                    action={
                      <IconButton
                        label="Remove attached material"
                        size="sm"
                        onClick={() => {
                          setUpload(null);
                          setMaterial(null);
                        }}
                      >
                        <X aria-hidden className="size-4" />
                      </IconButton>
                    }
                  >
                    {upload.characters?.toLocaleString()} characters read
                    {upload.truncated ? ' (truncated)' : ''}. {upload.privacy}
                  </Alert>
                ) : (
                  <Alert tone="warning" title={`${upload.filename} could not be read`}>
                    {upload.reason} You can paste the text instead — the assistant will not guess what the file said.
                  </Alert>
                )}
              </div>
            ) : null}

            {material && !upload ? (
              <Alert tone="accent" className="mb-3" title="Study material attached">
                {material.length.toLocaleString()} characters will be sent with your next message, wrapped as data only.
              </Alert>
            ) : null}

            <label className="sr-only" htmlFor="assistant-input">
              Your message
            </label>
            <TextArea
              id="assistant-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                // Enter sends, Shift+Enter adds a new line.
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  if (!sending) void send();
                }
              }}
              placeholder={activeMode?.inputPlaceholder ?? 'Ask anything about your studies…'}
              className="min-h-24"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".pdf,.txt,.md,.markdown,.csv,text/plain,application/pdf"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handleUpload(file);
                  }}
                />
                <Button
                  size="sm"
                  variant="outline"
                  loading={uploading}
                  onClick={() => fileRef.current?.click()}
                  icon={<Upload aria-hidden className="size-4" />}
                >
                  Attach PDF or TXT
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<FileUp aria-hidden className="size-4" />}
                  onClick={() => {
                    setMaterial(input);
                    setUpload({ ok: true, filename: 'Pasted text', characters: input.length, text: input, privacy: 'Sent only with your next message.' });
                  }}
                  disabled={!input.trim()}
                >
                  Use my message as material
                </Button>
                <span className="text-xs text-subtle">max {config?.uploads.maxMb ?? 8} MB</span>
              </div>

              <div className="flex items-center gap-2">
                {sending ? (
                  <Button size="sm" variant="outline" onClick={stopStreaming}>
                    Stop
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  loading={sending && !streamingText}
                  onClick={() => void send()}
                  disabled={sending || (!input.trim() && !material)}
                  icon={<Send aria-hidden className="size-4" />}
                >
                  Send
                </Button>
              </div>
            </div>
            <p className="mt-2 text-xs text-subtle">
              Enter sends · Shift+Enter adds a line · messages and answers are saved to your account so you can reopen them.
            </p>
          </div>
        </Card>
      </div>

      <Modal
        open={renaming}
        onOpenChange={setRenaming}
        title="Rename conversation"
        description="Only you see this name."
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenaming(false)}>
              Cancel
            </Button>
            <Button onClick={() => void rename()}>Save name</Button>
          </>
        }
      >
        <label className="sr-only" htmlFor="rename-input">
          Conversation name
        </label>
        <input
          id="rename-input"
          value={renameValue}
          onChange={(event) => setRenameValue(event.target.value)}
          className="w-full rounded-control border border-line-strong bg-surface px-3.5 py-2.5 text-sm"
          maxLength={120}
        />
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this conversation?"
        description="Every message in it will be removed from your account. Saved material stays in your library."
        confirmLabel="Delete conversation"
        onConfirm={removeConversation}
      />

      {studySet ? (
        <StudySetModal
          kind={studySet.kind}
          content={studySet.content}
          onClose={() => setStudySet(null)}
          onSave={(payload) =>
            saveMaterial.mutate({
              ...payload,
              subject: user?.subjects?.[0],
            })
          }
          saving={saveMaterial.isPending}
        />
      ) : null}
    </>
  );
}

function lastUserContent(messages: AIMessage[]): string {
  return [...messages].reverse().find((message) => message.role === 'user')?.content ?? '';
}

function firstLine(content: string): string {
  const line = content
    .split('\n')
    .map((entry) => entry.replace(/^[#>*\-\s]+/, '').trim())
    .find((entry) => entry.length > 3);
  return line ? line.slice(0, 90) : '';
}

function ConversationList({
  conversations,
  activeId,
  onSelect,
}: {
  conversations: ReturnType<typeof useConversations>;
  activeId: string | null;
  onSelect: (id: string) => void;
}) {
  if (conversations.isLoading) return <Spinner label="Loading history…" />;
  if (conversations.isError) {
    return <ErrorState title="History unavailable" onRetry={() => void conversations.refetch()} />;
  }
  const items = conversations.data?.items ?? [];
  if (items.length === 0) {
    return (
      <EmptyState
        tone="quiet"
        title="No conversations yet"
        description="Your first question will be saved here, so you can reopen it later."
      />
    );
  }
  return (
    <Card padding="sm" className="lg:max-h-[36rem] lg:overflow-y-auto">
      <h2 className="px-1 pb-2 text-xs font-medium uppercase tracking-wide text-subtle">History</h2>
      <ul className="space-y-1">
        {items.map((conversation) => (
          <li key={conversation.id}>
            <button
              type="button"
              onClick={() => onSelect(conversation.id)}
              aria-current={conversation.id === activeId ? 'true' : undefined}
              className={cn(
                'w-full rounded-control px-3 py-2.5 text-start transition-colors',
                conversation.id === activeId ? 'bg-primary-quiet' : 'hover:bg-surface-2',
              )}
            >
              <span className="block truncate text-sm text-ink">{conversation.title}</span>
              <span className="mt-0.5 block text-xs text-subtle">
                {conversation.messageCount ?? 0} message{conversation.messageCount === 1 ? '' : 's'} ·{' '}
                {formatRelative(conversation.updatedAt)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function MessageBubble({
  message,
  userName,
  onRegenerate,
  onSave,
  onDelete,
}: {
  message: AIMessage;
  userName: string;
  onRegenerate?: () => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  const [copied, setCopied] = useState(false);

  if (message.error && !message.content) {
    return (
      <div className="rounded-card border border-danger/30 bg-danger-quiet px-4 py-3" role="alert">
        <p className="text-sm font-medium text-ink">That answer did not complete</p>
        <p className="mt-1 text-sm text-muted">{message.error}</p>
        {onRegenerate ? (
          <Button size="sm" variant="outline" className="mt-2" onClick={onRegenerate}>
            Try again
          </Button>
        ) : null}
      </div>
    );
  }

  const isUser = message.role === 'user';

  return (
    <article
      className={cn(
        'rounded-card border px-4 py-3',
        isUser ? 'border-line bg-surface-2' : 'border-line bg-surface',
      )}
    >
      <header className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-xs font-medium text-subtle">
          <span
            aria-hidden="true"
            className={cn(
              'grid size-5 place-items-center rounded-full text-[0.65rem]',
              isUser ? 'bg-accent-quiet text-ink' : 'bg-primary-quiet text-primary',
            )}
          >
            {isUser ? userName.slice(0, 1).toUpperCase() : <Sparkles className="size-3" />}
          </span>
          {isUser ? 'You' : 'MindMate'}
          <span className="font-normal">{formatRelative(message.createdAt)}</span>
          {message.isDemo ? <Badge tone="warning">demo answer</Badge> : null}
        </p>

        {!isUser ? (
          <div className="flex items-center gap-1">
            <IconButton
              label={copied ? 'Copied' : 'Copy answer'}
              size="sm"
              onClick={async () => {
                await navigator.clipboard.writeText(message.content);
                setCopied(true);
                toast.success('Answer copied to the clipboard.');
                window.setTimeout(() => setCopied(false), 2500);
              }}
            >
              {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
            </IconButton>
            <IconButton label="Save this answer to your library" size="sm" onClick={onSave}>
              <Bookmark aria-hidden className="size-4" />
            </IconButton>
            {onRegenerate ? (
              <IconButton label="Write a different answer" size="sm" onClick={onRegenerate}>
                <RefreshCw aria-hidden className="size-4" />
              </IconButton>
            ) : null}
            <Menu
              label="Message actions"
              trigger={
                <button
                  type="button"
                  aria-label="More message actions"
                  className="rounded-lg p-1.5 text-subtle transition-colors hover:bg-surface-2 hover:text-ink"
                >
                  <Pencil aria-hidden className="size-3.5" />
                </button>
              }
              items={[{ label: 'Delete this message', destructive: true, icon: <Trash2 className="size-4" />, onSelect: onDelete }]}
            />
          </div>
        ) : null}
      </header>

      {isUser ? <p className="whitespace-pre-wrap text-sm text-ink">{message.content}</p> : <Markdown content={message.content} />}
    </article>
  );
}

/** Interactive flashcard / quiz viewer built from the assistant's own answer. */
function StudySetModal({
  kind,
  content,
  onClose,
  onSave,
  saving,
}: {
  kind: 'flashcards' | 'quiz';
  content: string;
  onClose: () => void;
  onSave: (input: { type: 'flashcards' | 'quiz'; title: string; content: string; data: unknown }) => void;
  saving: boolean;
}) {
  const cards = useMemo(() => parseFlashcards(content), [content]);
  const questions = useMemo(() => parseQuestions(content), [content]);
  const total = kind === 'flashcards' ? cards.length : questions.length;
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [answers, setAnswers] = useState<Record<number, string>>({});

  const card = cards[index];
  const question = questions[index];

  return (
    <Modal
      open
      onOpenChange={(open) => (!open ? onClose() : undefined)}
      title={kind === 'flashcards' ? 'Flashcards' : 'Practice questions'}
      description={
        kind === 'flashcards'
          ? 'Try to answer out loud before revealing the back. Recalling beats re-reading.'
          : 'Write your answer first, then compare with the expected one. Order does not matter.'
      }
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button
            loading={saving}
            onClick={() =>
              onSave({
                type: kind,
                title: kind === 'flashcards' ? 'Flashcard set' : 'Practice questions',
                content,
                data:
                  kind === 'flashcards'
                    ? { cards }
                    : { questions: questions.map((entry) => ({ question: entry.question, answer: entry.answer })) },
              })
            }
            icon={<Bookmark aria-hidden className="size-4" />}
          >
            Save to library
          </Button>
        </>
      }
    >
      {total === 0 ? (
        <Alert tone="warning" title="Nothing to study here">
          That answer did not contain {kind === 'flashcards' ? 'front/back cards' : 'numbered questions with answers'}.
          Ask again using the {kind === 'flashcards' ? 'Flashcards' : 'Quiz'} mode.
        </Alert>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <SegmentedControl
              label="Progress"
              size="sm"
              value={String(index)}
              onChange={(value) => {
                setIndex(Number(value));
                setRevealed(false);
              }}
              options={Array.from({ length: total }, (_, position) => ({
                value: String(position),
                label: String(position + 1),
              }))}
            />
            <span className="shrink-0 text-xs text-subtle">
              {index + 1} of {total}
            </span>
          </div>

          {kind === 'flashcards' && card ? (
            <div className="space-y-3">
              <Card tone="quiet" className="min-h-32">
                <p className="text-xs uppercase tracking-wide text-subtle">Front</p>
                <p className="mt-2 font-display text-lg text-ink">{card.front}</p>
              </Card>
              {revealed ? (
                <Card tone="accent" className="min-h-32">
                  <p className="text-xs uppercase tracking-wide text-subtle">Back</p>
                  <p className="mt-2 text-base text-ink">{card.back}</p>
                </Card>
              ) : (
                <Button block variant="outline" onClick={() => setRevealed(true)}>
                  Reveal the back
                </Button>
              )}
              <div className="flex items-center justify-between gap-3">
                <Button
                  variant="ghost"
                  disabled={index === 0}
                  onClick={() => {
                    setIndex((current) => Math.max(0, current - 1));
                    setRevealed(false);
                  }}
                  icon={<ChevronLeft aria-hidden className="size-4" />}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  disabled={index >= total - 1}
                  onClick={() => {
                    setIndex((current) => Math.min(total - 1, current + 1));
                    setRevealed(false);
                  }}
                >
                  Next
                  <ChevronRight aria-hidden className="size-4" />
                </Button>
              </div>
            </div>
          ) : null}

          {kind === 'quiz' && question ? (
            <div className="space-y-3">
              <Card tone="quiet">
                <p className="text-xs uppercase tracking-wide text-subtle">Question {index + 1}</p>
                <p className="mt-2 text-base text-ink">{question.question}</p>
              </Card>
              <label className="sr-only" htmlFor="quiz-answer">
                Your answer
              </label>
              <TextArea
                id="quiz-answer"
                value={answers[index] ?? ''}
                onChange={(event) => setAnswers((current) => ({ ...current, [index]: event.target.value }))}
                placeholder="Write your answer before revealing the expected one…"
              />
              {revealed ? (
                <Alert tone="success" title="Expected answer">
                  {question.answer}
                </Alert>
              ) : (
                <Button block variant="outline" onClick={() => setRevealed(true)}>
                  Show the expected answer
                </Button>
              )}
              <div className="flex items-center justify-between gap-3">
                <Button
                  variant="ghost"
                  disabled={index === 0}
                  onClick={() => {
                    setIndex((current) => Math.max(0, current - 1));
                    setRevealed(false);
                  }}
                  icon={<ChevronLeft aria-hidden className="size-4" />}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  disabled={index >= total - 1}
                  onClick={() => {
                    setIndex((current) => Math.min(total - 1, current + 1));
                    setRevealed(false);
                  }}
                >
                  Next
                  <ChevronRight aria-hidden className="size-4" />
                </Button>
              </div>
            </div>
          ) : null}

          <p className="text-xs text-subtle">
            Answers you wrote are only kept while this window is open. Save the set to revisit it later.
            {answers[0] ? ` ${Object.keys(answers).length} answer(s) written.` : ''}
          </p>
        </div>
      )}
    </Modal>
  );
}
