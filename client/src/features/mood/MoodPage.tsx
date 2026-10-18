import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HeartHandshake, History, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { MOOD_DEFAULTS, MOOD_SUPPORT, MoodGlyph, moodLabel } from '../../components/common/MoodGlyph';
import { PageHeader } from '../../components/layout/AppShell';
import { Card, CardHeader, EmptyState, Skeleton } from '../../components/ui/card';
import { Button, IconButton } from '../../components/ui/button';
import { Field, TextArea } from '../../components/ui/field';
import { Alert, ErrorState } from '../../components/ui/feedback';
import { ConfirmDialog } from '../../components/ui/overlay';
import { api, ApiError } from '../../lib/api';
import { cn, formatRelative } from '../../lib/utils';
import { useAudio } from '../../providers/AudioProvider';
import type { MoodId, MoodSuggestion } from '../../types/api';

const ACTIVITIES: { id: string; label: string }[] = [
  { id: 'short-session', label: 'Start a short study session' },
  { id: 'review-easy', label: 'Review something easy' },
  { id: 'break', label: 'Take a short break' },
  { id: 'calm-audio', label: 'Listen to calming sounds' },
  { id: 'organise', label: 'Organise my tasks' },
  { id: 'ai', label: 'Talk to the AI study assistant' },
  { id: 'skip', label: 'Skip the suggestions' },
];

export function MoodPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const audio = useAudio();

  const catalogue = useQuery({ queryKey: ['moods', 'catalogue'], queryFn: () => api.moods.catalogue(), staleTime: 10 * 60_000 });
  const history = useQuery({ queryKey: ['moods', 'history'], queryFn: () => api.moods.list({ limit: 30 }), staleTime: 15_000 });
  const summary = useQuery({ queryKey: ['moods', 'summary'], queryFn: () => api.moods.summary(), staleTime: 30_000 });

  const [selected, setSelected] = useState<MoodId | null>(null);
  const [note, setNote] = useState('');
  const [activity, setActivity] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<MoodSuggestion[] | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const record = useMutation({
    mutationFn: () => api.moods.create({ mood: selected!, note: note.trim() || undefined, helpfulActivity: activity ?? undefined }),
    onSuccess: (result) => {
      setSuggestions(result.suggestions);
      toast.success('Check-in saved privately to your account.');
      void queryClient.invalidateQueries({ queryKey: ['moods'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'That check-in could not be saved. Nothing was lost.'),
  });

  const removeEntry = useMutation({
    mutationFn: (id: string) => api.moods.remove(id),
    onSuccess: () => {
      toast.success('Check-in deleted.');
      void queryClient.invalidateQueries({ queryKey: ['moods'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'That entry could not be deleted.'),
  });

  const clearAll = useMutation({
    mutationFn: () => api.moods.clear(),
    onSuccess: (result) => {
      toast.success(`Cleared ${result.deleted} check-in(s).`);
      void queryClient.invalidateQueries({ queryKey: ['moods'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Your history could not be cleared.'),
  });

  /** Local aliases keep TypeScript's narrowing inside the JSX callbacks below. */
  const summaryData = summary.data;
  const historyItems = history.data?.items ?? [];

  const actOnSuggestion = (suggestion: MoodSuggestion) => {
    switch (suggestion.action) {
      case 'short-session':
      case 'review-easy':
        navigate(`/planner?start=${suggestion.suggestedMinutes ?? 15}`);
        break;
      case 'break':
        navigate('/music?preset=rest-mode');
        break;
      case 'calm-audio':
        if (suggestion.presetId) void audio.playPreset(suggestion.presetId);
        navigate('/music');
        break;
      case 'organise':
        navigate('/planner');
        break;
      case 'ai':
        navigate('/assistant?mode=revise');
        break;
      default:
        break;
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Mood & wellbeing"
        title="How are you arriving today?"
        description="Optional, private and never a test. Nothing here is scored, and skipping it is a perfectly normal choice."
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {/* ------------------------------------------------------- Check-in */}
          <Card>
            <CardHeader
              icon={<HeartHandshake className="size-5" />}
              title="Choose what feels closest"
              description="Labels and icons, not colours alone — everything is readable in every theme."
            />

            {catalogue.isLoading ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {Array.from({ length: 8 }).map((_, index) => (
                  <Skeleton key={index} className="h-16" />
                ))}
              </div>
            ) : (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {MOOD_DEFAULTS.map((mood) => {
                  const isSelected = selected === mood.id;
                  return (
                    <button
                      key={mood.id}
                      type="button"
                      onClick={() => {
                        setSelected(mood.id);
                        setSuggestions(null);
                      }}
                      aria-pressed={isSelected}
                      className={cn(
                        'flex items-start gap-3 rounded-control border px-4 py-3 text-start transition-colors',
                        isSelected ? 'border-primary-soft bg-primary-quiet' : 'border-line hover:border-primary-soft',
                      )}
                    >
                      <MoodGlyph mood={mood.id} className={isSelected ? 'text-primary' : 'text-subtle'} />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-ink">{mood.label}</span>
                        <span className="mt-0.5 block text-xs text-subtle">{mood.description}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {selected ? (
              <div className="mt-6 space-y-4 border-t border-line pt-5">
                <Alert tone="accent">{MOOD_SUPPORT[selected]}</Alert>

                <Field
                  label="What would feel helpful right now? (optional)"
                  hint="Pick one, or none at all."
                >
                  {() => (
                    <div className="flex flex-wrap gap-2">
                      {ACTIVITIES.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => setActivity(activity === entry.id ? null : entry.id)}
                          aria-pressed={activity === entry.id}
                          className={cn(
                            'rounded-full border px-3 py-1.5 text-sm transition-colors',
                            activity === entry.id
                              ? 'border-primary-soft bg-primary-quiet text-ink'
                              : 'border-line-strong text-muted hover:text-ink',
                          )}
                        >
                          {entry.label}
                        </button>
                      ))}
                    </div>
                  )}
                </Field>

                <Field
                  label="Anything you want to note? (optional)"
                  hint="Saved privately to your account. Not sent to the AI provider, and never visible to anyone else."
                >
                  {({ id }) => (
                    <TextArea
                      id={id}
                      value={note}
                      maxLength={1000}
                      placeholder="A sentence is plenty — or leave it empty."
                      className="min-h-20"
                      onChange={(event) => setNote(event.target.value)}
                    />
                  )}
                </Field>

                <div className="flex flex-wrap gap-2">
                  <Button loading={record.isPending} onClick={() => record.mutate()}>
                    Save this check-in
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setSelected(null);
                      setNote('');
                      setActivity(null);
                      setSuggestions(null);
                    }}
                  >
                    Clear the form
                  </Button>
                </div>
              </div>
            ) : null}
          </Card>

          {/* ------------------------------------------------------ Suggestions */}
          {suggestions ? (
            <Card tone="primary">
              <CardHeader icon={<Sparkles className="size-5" />} title="A few gentle suggestions" />
              <ul className="mt-4 space-y-2.5">
                {suggestions.map((suggestion) => (
                  <li key={suggestion.id} className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-surface px-4 py-3">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">{suggestion.label}</span>
                      <span className="mt-0.5 block text-xs text-subtle">{suggestion.description}</span>
                    </span>
                    {suggestion.action !== 'none' ? (
                      <Button size="sm" variant="outline" onClick={() => actOnSuggestion(suggestion)}>
                        Do this
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-subtle">
                These are general wellbeing ideas, not medical advice, and MindMate cannot assess how you are feeling.
              </p>
            </Card>
          ) : null}
        </div>

        {/* --------------------------------------------------------- Sidebar */}
        <div className="space-y-5">
          <Card tone="quiet">
            <CardHeader icon={<History className="size-5" />} title="This week" level={3} />
            {summary.isLoading ? (
              <Skeleton className="mt-4 h-24" />
            ) : summary.isError || !summaryData ? (
              <ErrorState className="mt-4" title="Overview unavailable" onRetry={() => void summary.refetch()} />
            ) : summaryData.total === 0 ? (
              <p className="mt-4 text-sm text-muted">
                No check-ins this week. That is not a problem to fix — the feature is here when you want it.
              </p>
            ) : (
              <>
                <ul className="mt-4 space-y-2">
                  {summaryData.days.map((day) => (
                    <li key={day.date} className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-muted">{new Date(day.date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}</span>
                      {day.entries.length === 0 ? (
                        <span className="text-xs text-subtle">—</span>
                      ) : (
                        <span className="flex items-center gap-1.5">
                          {day.entries.map((entry) => (
                            <MoodGlyph key={entry.id} mood={entry.mood} size="sm" className="text-primary" />
                          ))}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-subtle">{summaryData.note}</p>
              </>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Your check-in history"
              description="Private to your account."
              level={3}
              action={
                historyItems.length > 0 ? (
                  <IconButton label="Clear all check-ins" size="sm" onClick={() => setConfirmClear(true)}>
                    <Trash2 aria-hidden className="size-4" />
                  </IconButton>
                ) : undefined
              }
            />
            <div className="mt-4">
              {history.isLoading ? (
                <Skeleton className="h-24" />
              ) : historyItems.length === 0 ? (
                <EmptyState
                  tone="quiet"
                  title="Nothing recorded yet"
                  description="When you save a check-in it appears here, and you can delete any entry at any time."
                />
              ) : (
                <ul className="space-y-2">
                  {historyItems.map((entry) => (
                    <li key={entry.id} className="rounded-control border border-line px-3.5 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <MoodGlyph mood={entry.mood} size="sm" className="mt-0.5 text-primary" />
                          <div className="min-w-0">
                            <p className="text-sm text-ink">{moodLabel(entry.mood)}</p>
                            <p className="text-xs text-subtle">{formatRelative(entry.createdAt)}</p>
                            {entry.note ? <p className="mt-1 line-clamp-2 text-xs text-muted">{entry.note}</p> : null}
                          </div>
                        </div>
                        <IconButton
                          label={`Delete the ${moodLabel(entry.mood)} check-in`}
                          size="sm"
                          onClick={() => setDeletingId(entry.id)}
                        >
                          <Trash2 aria-hidden className="size-4" />
                        </IconButton>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {(history.data?.meta.total ?? 0) > historyItems.length ? (
              <p className="mt-3 text-xs text-subtle">
                Showing the most recent {historyItems.length} of {history.data?.meta.total}.
              </p>
            ) : null}
          </Card>

          <Card tone="quiet">
            <CardHeader title="What this page is not" level={3} />
            <p className="mt-3 text-sm text-muted">
              MindMate cannot diagnose anything, and will never label a mood as good or bad. If things feel heavy,
              talking to a person — a friend, a tutor, a doctor or a support line — is the right kind of help. This page
              is simply a quiet place to notice how you are.
            </p>
            <Link className="mt-3 inline-block text-sm text-primary underline underline-offset-4" to="/about#privacy">
              Read how your notes are stored
            </Link>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Clear your entire mood history?"
        description="Every check-in and private note you have saved will be deleted. This cannot be undone."
        confirmLabel="Clear everything"
        onConfirm={async () => {
          await clearAll.mutateAsync();
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingId)}
        onOpenChange={(open) => (!open ? setDeletingId(null) : undefined)}
        title="Delete this check-in?"
        description="Only this entry will be removed."
        confirmLabel="Delete entry"
        onConfirm={async () => {
          if (deletingId) await removeEntry.mutateAsync(deletingId);
          setDeletingId(null);
        }}
      />
    </>
  );
}
