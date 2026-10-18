import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  Layers,
  Pencil,
  Search,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Card, EmptyState, Skeleton } from '../../components/ui/card';
import { Button, IconButton } from '../../components/ui/button';
import { SegmentedControl } from '../../components/ui/controls';
import { Field, Select, TextArea, TextInput } from '../../components/ui/field';
import { ErrorState } from '../../components/ui/feedback';
import { ConfirmDialog, Modal } from '../../components/ui/overlay';
import { Markdown } from '../../lib/markdown';
import { api, ApiError } from '../../lib/api';
import { cn, formatRelative } from '../../lib/utils';
import type { FlashcardData, MaterialType, QuizData, SavedMaterial } from '../../types/api';

const TYPE_LABELS: Record<MaterialType, string> = {
  summary: 'Summary',
  flashcards: 'Flashcards',
  quiz: 'Quiz set',
  response: 'Saved answer',
  study_plan: 'Study plan',
  note: 'Note',
};

export function SavedMaterialsPage() {
  const queryClient = useQueryClient();
  const [type, setType] = useState<MaterialType | ''>('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'recent' | 'title' | 'type'>('recent');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<SavedMaterial | null>(null);
  const [deleting, setDeleting] = useState<SavedMaterial | null>(null);

  const materials = useQuery({
    queryKey: ['saved', { type, search, sort }],
    queryFn: () =>
      api.saved.list({ type: type || undefined, search: search || undefined, sort, limit: 60 }),
    staleTime: 15_000,
  });

  const detail = useQuery({
    queryKey: ['saved', 'item', openId],
    queryFn: () => api.saved.get(openId!),
    enabled: Boolean(openId),
  });

  const remove = useMutation({
    mutationFn: (material: SavedMaterial) => api.saved.remove(material.id),
    onSuccess: () => {
      toast.success('Removed from your library.');
      void queryClient.invalidateQueries({ queryKey: ['saved'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'That item could not be deleted.'),
  });

  const counts = (materials.data?.meta.counts as { type: MaterialType; count: number }[] | undefined) ?? [];
  const items = materials.data?.items ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Saved materials"
        title="Your library"
        description="Everything you have saved: summaries, flashcards, quiz sets, study plans and single answers. Only your account can see these."
        action={
          <Link
            className="inline-flex h-9 items-center gap-2 rounded-control border border-line-strong bg-surface px-3 text-sm text-ink transition-colors hover:bg-surface-2"
            to="/assistant"
          >
            <Wand2 aria-hidden className="size-4" />
            Create something new
          </Link>
        }
      />

      <Card className="mb-5">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            label="Filter by type"
            value={type || 'all'}
            onChange={(value) => setType(value === 'all' ? '' : (value as MaterialType))}
            options={[
              { value: 'all', label: 'Everything' },
              ...(Object.keys(TYPE_LABELS) as MaterialType[]).map((entry) => ({
                value: entry,
                label: TYPE_LABELS[entry],
              })),
            ]}
          />
          <div className="relative min-w-48 flex-1">
            <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
            <label className="sr-only" htmlFor="saved-search">
              Search your library
            </label>
            <TextInput
              id="saved-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search titles and content"
              className="ps-10"
            />
          </div>
          <div className="min-w-40">
            <label className="sr-only" htmlFor="saved-sort">
              Sort by
            </label>
            <Select id="saved-sort" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
              <option value="recent">Most recent</option>
              <option value="title">Title A–Z</option>
              <option value="type">Type</option>
            </Select>
          </div>
        </div>
        {counts.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {counts.map((entry) => (
              <Badge key={entry.type} tone="neutral">
                {TYPE_LABELS[entry.type]}: {entry.count}
              </Badge>
            ))}
          </div>
        ) : null}
      </Card>

      {materials.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-40" />
          ))}
        </div>
      ) : materials.isError ? (
        <ErrorState
          title="We could not load your library"
          description="Your saved material is safe. This is only a loading problem."
          onRetry={() => void materials.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="size-5" />}
          title={search || type ? 'Nothing matches those filters' : 'Your library is empty'}
          description={
            search || type
              ? 'Try clearing the search or choosing a different type.'
              : 'Save an assistant answer, a flashcard set or a study plan and it will appear here, ready to reopen.'
          }
          action={
            <Link
              className="inline-flex h-9 items-center rounded-control bg-primary px-4 text-sm text-on-primary"
              to="/assistant"
            >
              Ask the assistant something
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((material) => (
            <Card as="li" key={material.id} className="flex flex-col" interactive>
              <div className="flex items-start justify-between gap-3">
                <Badge tone="accent">{TYPE_LABELS[material.type]}</Badge>
                <div className="flex items-center gap-1">
                  <IconButton label={`Edit ${material.title}`} size="sm" onClick={() => setEditing(material)}>
                    <Pencil aria-hidden className="size-4" />
                  </IconButton>
                  <IconButton label={`Delete ${material.title}`} size="sm" onClick={() => setDeleting(material)}>
                    <Trash2 aria-hidden className="size-4" />
                  </IconButton>
                </div>
              </div>

              <h2 className="mt-3 font-display text-base font-semibold text-ink">{material.title}</h2>
              <p className="mt-1 line-clamp-3 flex-1 text-sm text-muted">
                {material.content.replace(/[#*>`]/g, '').slice(0, 180)}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-subtle">
                <span>{material.subject ?? 'no subject'}</span>
                <span>updated {formatRelative(material.updatedAt)}</span>
              </div>

              <Button className="mt-3" size="sm" variant="outline" onClick={() => setOpenId(material.id)}>
                Open
              </Button>
            </Card>
          ))}
        </ul>
      )}

      <MaterialViewer
        material={detail.data ?? null}
        loading={detail.isLoading}
        onClose={() => setOpenId(null)}
      />

      <EditMaterialDialog
        material={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          void queryClient.invalidateQueries({ queryKey: ['saved'] });
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => (!open ? setDeleting(null) : undefined)}
        title="Delete this saved item?"
        description={deleting ? `“${deleting.title}” will be removed from your library permanently.` : ''}
        confirmLabel="Delete item"
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting);
          setDeleting(null);
        }}
      />
    </>
  );
}

/** Reopens saved content, including interactive flashcard and quiz sets. */
function MaterialViewer({
  material,
  loading,
  onClose,
}: {
  material: SavedMaterial | null;
  loading: boolean;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const cards = useMemo(() => {
    const data = material?.data as FlashcardData | null | undefined;
    return Array.isArray(data?.cards) ? data.cards : [];
  }, [material]);

  const questions = useMemo(() => {
    const data = material?.data as QuizData | null | undefined;
    return Array.isArray(data?.questions) ? data.questions : [];
  }, [material]);

  if (!material && !loading) return null;

  return (
    <Modal
      open={Boolean(material) || loading}
      onOpenChange={(open) => (!open ? onClose() : undefined)}
      title={material?.title ?? 'Loading…'}
      description={material ? `${TYPE_LABELS[material.type]} · ${material.subject ?? 'no subject'}` : undefined}
      size="lg"
      footer={
        material ? (
          <>
            <Button
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(material.content);
                toast.success('Copied to the clipboard.');
              }}
              icon={<Copy aria-hidden className="size-4" />}
            >
              Copy text
            </Button>
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
          </>
        ) : null
      }
    >
      {loading || !material ? (
        <Skeleton className="h-40" />
      ) : cards.length > 0 ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted">
              Card {index + 1} of {cards.length}
            </span>
            <div className="flex items-center gap-1.5">
              <IconButton
                label="Previous card"
                size="sm"
                disabled={index === 0}
                onClick={() => {
                  setIndex((current) => Math.max(0, current - 1));
                  setRevealed(false);
                }}
              >
                <ChevronLeft aria-hidden className="size-4" />
              </IconButton>
              <IconButton
                label="Next card"
                size="sm"
                disabled={index >= cards.length - 1}
                onClick={() => {
                  setIndex((current) => Math.min(cards.length - 1, current + 1));
                  setRevealed(false);
                }}
              >
                <ChevronRight aria-hidden className="size-4" />
              </IconButton>
            </div>
          </div>
          <Card tone="quiet" className="min-h-28">
            <p className="text-xs uppercase tracking-wide text-subtle">Front</p>
            <p className="mt-2 font-display text-lg text-ink">{cards[index]?.front}</p>
          </Card>
          {revealed ? (
            <Card tone="accent" className="min-h-28">
              <p className="text-xs uppercase tracking-wide text-subtle">Back</p>
              <p className="mt-2 text-base text-ink">{cards[index]?.back}</p>
            </Card>
          ) : (
            <Button block variant="outline" onClick={() => setRevealed(true)}>
              Reveal the back
            </Button>
          )}
        </div>
      ) : questions.length > 0 ? (
        <div className="space-y-4">
          {questions.map((entry, position) => (
            <Card key={position} tone="quiet">
              <p className="text-xs uppercase tracking-wide text-subtle">Question {position + 1}</p>
              <p className="mt-1.5 text-sm text-ink">{entry.question}</p>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm text-primary">Show the expected answer</summary>
                <p className="mt-2 text-sm text-muted">{entry.answer}</p>
              </details>
            </Card>
          ))}
        </div>
      ) : (
        <Markdown content={material.content} />
      )}
    </Modal>
  );
}

function EditMaterialDialog({
  material,
  onClose,
  onSaved,
}: {
  material: SavedMaterial | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(material?.title ?? '');
  const [content, setContent] = useState(material?.content ?? '');
  const [subject, setSubject] = useState(material?.subject ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Keep the fields in step when a different item is opened.
  const key = material?.id ?? 'none';
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setTitle(material?.title ?? '');
    setContent(material?.content ?? '');
    setSubject(material?.subject ?? '');
    setError(null);
  }

  const save = async () => {
    if (!material) return;
    if (!title.trim()) {
      setError('Give this item a title.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.saved.update(material.id, {
        title: title.trim(),
        content,
        subject: subject.trim() || null,
      });
      toast.success('Saved.');
      onSaved();
    } catch (saveError) {
      setError(saveError instanceof ApiError ? saveError.message : 'That change could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(material)}
      onOpenChange={(open) => (!open ? onClose() : undefined)}
      title="Edit saved item"
      description="Fix a title, trim an answer down, or relabel the subject."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? (
          <p className="rounded-control bg-danger-quiet px-3.5 py-2.5 text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}

        <Field label="Title" required>
          {({ id }) => (
            <TextInput id={id} value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} />
          )}
        </Field>

        <Field label="Subject" hint="Used for filtering in your library.">
          {({ id }) => (
            <TextInput id={id} value={subject} maxLength={80} onChange={(event) => setSubject(event.target.value)} />
          )}
        </Field>

        <Field label="Content" hint="Markdown is supported.">
          {({ id }) => (
            <TextArea
              id={id}
              value={content}
              className={cn('min-h-56 font-mono text-xs', 'leading-relaxed')}
              onChange={(event) => setContent(event.target.value)}
            />
          )}
        </Field>

        <div className="rounded-control border border-line bg-surface-2 px-3.5 py-3">
          <p className="mb-2 flex items-center gap-2 text-xs font-medium text-subtle">
            <BookOpen aria-hidden className="size-3.5" /> Preview
          </p>
          <Markdown content={content} />
        </div>

        {material?.type === 'flashcards' ? (
          <p className="flex items-center gap-2 text-xs text-subtle">
            <Layers aria-hidden className="size-3.5" />
            Editing the text does not change the saved card data, so the interactive viewer keeps working.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
