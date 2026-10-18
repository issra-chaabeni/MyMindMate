import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Bookmark,
  Check,
  Clock,
  HeartPulse,
  Leaf,
  ListTodo,
  Music,
  RefreshCw,
  Sparkles,
  Star,
  Timer,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { MoodGlyph, moodLabel } from '../../components/common/MoodGlyph';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Card, CardHeader, EmptyState } from '../../components/ui/card';
import { Button, IconButton, LinkButton } from '../../components/ui/button';
import { ErrorState, LoadingPage, ProgressBar } from '../../components/ui/feedback';
import { useTranslation } from '../../i18n';
import { api, ApiError } from '../../lib/api';
import { formatDuration, formatRelative, greetingFor } from '../../lib/utils';
import { useAuth } from '../../providers/AuthProvider';
import type { StudyTask } from '../../types/api';

const STUDY_INTENTS = [
  { id: 'focus', label: 'I want to focus', description: 'Straight into a timer with your default sound.', to: '/planner?start=default' },
  { id: 'understand', label: 'I need help understanding something', description: 'Open the assistant in explain mode.', to: '/assistant?mode=explain' },
  { id: 'revise', label: 'I want to revise', description: 'Assistant in revise mode, or review an easy task.', to: '/assistant?mode=revise' },
  { id: 'gentle', label: 'I need a gentle start', description: 'A short ten-minute session, nothing more.', to: '/planner?start=10' },
  { id: 'break', label: 'I want a short break', description: 'Calm sound and no expectations.', to: '/music?preset=rest-mode' },
];

export function DashboardPage() {
  const { t, language } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const dashboard = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.dashboard(),
    staleTime: 20_000,
  });

  const refreshQuote = useMutation({
    mutationFn: (excludeId?: string) => api.quotes.daily(excludeId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
  });

  const favouriteQuote = useMutation({
    mutationFn: ({ id, favourite }: { id: string; favourite: boolean }) =>
      favourite ? api.quotes.unfavourite(id) : api.quotes.favourite(id),
    onSuccess: (_quote, variables) => {
      toast.success(variables.favourite ? 'Removed from favourites.' : 'Saved to your favourite quotes.');
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'That could not be saved.'),
  });

  const startSession = useMutation({
    mutationFn: (input: { taskId?: string | null; subject?: string; plannedMinutes: number }) => api.sessions.start(input),
    onSuccess: (session) => {
      toast.success('Session started. Take it at your own pace.');
      navigate(`/planner?session=${session.id}`);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'That session could not be started.'),
  });

  const completeTask = useMutation({
    mutationFn: (task: StudyTask) => api.tasks.update(task.id, { status: 'done' }),
    onSuccess: () => {
      toast.success('Marked as done. Nice work.');
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'That task could not be updated.'),
  });

  if (dashboard.isLoading) return <LoadingPage />;
  if (dashboard.isError || !dashboard.data) {
    return (
      <ErrorState
        title="We could not load your dashboard"
        description="Your data is safe. This is only a loading problem."
        onRetry={() => void dashboard.refetch()}
      />
    );
  }

  const data = dashboard.data;
  const greeting = greetingFor(data.greeting.timeOfDay, language);
  const todayTasks = data.today.tasks;
  const goal = data.today.goalMinutes;

  return (
    <>
      <PageHeader
        eyebrow={formatRelative(data.greeting.date, language) || 'today'}
        title={`${greeting}, ${data.greeting.name.split(' ')[0]}`}
        description={data.greeting.message}
      />

      {/* ------------------------------------------------ How would you like to study */}
      <Card tone="primary" className="mb-5">
        <CardHeader
          icon={<Leaf className="size-5" />}
          title="How would you like to study today?"
          description="Pick whatever fits right now. Every option is a real workflow, and nothing is locked in."
        />
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {STUDY_INTENTS.map((intent) => (
            <Link
              key={intent.id}
              to={intent.to}
              className="group flex items-start justify-between gap-3 rounded-control border border-line bg-surface px-4 py-3 transition-colors hover:border-primary-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">{intent.label}</span>
                <span className="mt-0.5 block text-xs text-subtle">{intent.description}</span>
              </span>
              <ArrowRight
                aria-hidden
                className="mt-1 size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5 rtl-flip"
              />
            </Link>
          ))}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {/* --------------------------------------------------------- Today's plan */}
          <Card>
            <CardHeader
              icon={<ListTodo className="size-5" />}
              title={t('dashboard.today') === 'today' ? "Today's study plan" : `Plan — ${t('dashboard.today')}`}
              description={
                goal
                  ? `${formatDuration(data.today.minutes)} studied · goal ${formatDuration(goal)}`
                  : `${formatDuration(data.today.minutes)} studied so far today`
              }
              action={
                <LinkButton to="/planner" variant="ghost" size="sm">
                  Open planner
                </LinkButton>
              }
            />

            {goal ? (
              <div className="mt-4">
                <ProgressBar
                  value={data.today.minutes}
                  max={goal}
                  label="Progress towards today's study goal"
                  tone={data.today.minutes >= goal ? 'success' : 'primary'}
                />
                <p className="mt-1.5 text-xs text-subtle">
                  {data.today.minutes >= goal
                    ? 'Goal reached. Anything else today is a bonus.'
                    : 'Goals are a direction, not a debt. Stopping early is allowed.'}
                </p>
              </div>
            ) : null}

            <div className="mt-5">
              {todayTasks.length === 0 ? (
                <EmptyState
                  icon={<ListTodo className="size-5" />}
                  title="Nothing planned for today"
                  description={
                    data.openTaskCount > 0
                      ? 'You have open tasks without a date. Adding a due date brings them here.'
                      : 'Creating one small task is the easiest way to start. Add it and come back.'
                  }
                  action={
                    <LinkButton to="/planner" size="sm">
                      {data.openTaskCount > 0 ? 'Schedule a task' : 'Create your first task'}
                    </LinkButton>
                  }
                />
              ) : (
                <ul className="space-y-2.5">
                  {todayTasks.map((task) => (
                    <li
                      key={task.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-surface-2 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{task.title}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
                          {task.subject ? <span>{task.subject}</span> : null}
                          {task.estimatedMinutes ? (
                            <span className="flex items-center gap-1">
                              <Clock aria-hidden className="size-3" />
                              {formatDuration(task.estimatedMinutes)}
                            </span>
                          ) : null}
                          {task.priority === 'high' ? <Badge tone="highlight">higher priority</Badge> : null}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          icon={<Timer aria-hidden className="size-4" />}
                          loading={startSession.isPending && startSession.variables?.taskId === task.id}
                          onClick={() =>
                            startSession.mutate({
                              taskId: task.id,
                              subject: task.subject ?? undefined,
                              plannedMinutes: task.estimatedMinutes ?? user?.preferences.preferredStudyMinutes ?? 25,
                            })
                          }
                        >
                          Start
                        </Button>
                        <IconButton
                          label={`Mark "${task.title}" as done`}
                          size="sm"
                          onClick={() => completeTask.mutate(task)}
                        >
                          <Check aria-hidden className="size-4" />
                        </IconButton>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {data.overdueTasks.length > 0 ? (
              <div className="mt-5 rounded-control border border-highlight/40 bg-highlight-quiet px-4 py-3">
                <p className="text-sm font-medium text-ink">
                  {data.overdueTasks.length} task{data.overdueTasks.length === 1 ? '' : 's'} slipped past their date
                </p>
                <p className="mt-1 text-sm text-muted">
                  That happens. Move them, shrink them, or delete them — all three are fine.
                </p>
                <LinkButton to="/planner?filter=overdue" variant="outline" size="sm" className="mt-3">
                  Review them
                </LinkButton>
              </div>
            ) : null}
          </Card>

          {/* ------------------------------------------------------------- Quote */}
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <blockquote className="min-w-0 flex-1">
                <p className="font-display text-lg font-medium leading-relaxed text-ink">
                  “{data.quote?.text ?? 'Small steps still move you forward.'}”
                </p>
                <footer className="mt-2 text-xs text-subtle">
                  {data.quote?.author ? `${data.quote.author} · ` : ''}
                  {data.quote?.isOriginal ? 'original to MindMate AI' : data.quote?.category ?? 'encouragement'}
                </footer>
              </blockquote>
              <div className="flex items-center gap-1.5">
                <IconButton
                  label={t('quote.refresh')}
                  loading={refreshQuote.isPending}
                  onClick={() => refreshQuote.mutate(data.quote?.id)}
                >
                  <RefreshCw aria-hidden className="size-4" />
                </IconButton>
                {data.quote ? (
                  <IconButton
                    label={data.quote.favourite ? 'Remove from favourite quotes' : t('quote.save')}
                    variant={data.quote.favourite ? 'soft' : 'ghost'}
                    loading={favouriteQuote.isPending}
                    onClick={() => favouriteQuote.mutate({ id: data.quote!.id, favourite: data.quote!.favourite })}
                  >
                    <Star aria-hidden className="size-4" fill={data.quote.favourite ? 'currentColor' : 'none'} />
                  </IconButton>
                ) : null}
              </div>
            </div>
          </Card>

          {/* --------------------------------------------------- Recent activity */}
          <Card>
            <CardHeader
              icon={<Clock className="size-5" />}
              title="Recent activity"
              description="What you have actually done, newest first."
            />
            <div className="mt-4 space-y-4">
              {data.recent.sessions.length === 0 &&
              data.recent.materials.length === 0 &&
              data.recent.conversations.length === 0 ? (
                <EmptyState
                  tone="quiet"
                  title="No activity yet"
                  description="Once you finish a session, save a summary or ask the assistant something, it will appear here."
                  action={<LinkButton to="/assistant" size="sm" variant="outline">Ask the assistant something</LinkButton>}
                />
              ) : (
                <ul className="space-y-2.5">
                  {data.recent.sessions.slice(0, 4).map((session) => (
                    <li key={session.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span aria-hidden="true" className="text-primary">
                          <Timer className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-ink">
                            {session.task?.title ?? session.subject ?? 'Study session'}
                          </span>
                          <span className="block text-xs text-subtle">
                            {formatRelative(session.endedAt ?? session.startedAt)}
                            {session.status === 'abandoned' ? ' · stopped early' : ''}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted">
                        {session.actualMinutes ? formatDuration(session.actualMinutes) : `${session.plannedMinutes} min planned`}
                      </span>
                    </li>
                  ))}
                  {data.recent.materials.slice(0, 3).map((material) => (
                    <li key={material.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span aria-hidden="true" className="text-accent">
                          <Bookmark className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-ink">{material.title}</span>
                          <span className="block text-xs text-subtle">
                            saved {formatRelative(material.updatedAt)} · {material.type.replace('_', ' ')}
                          </span>
                        </span>
                      </span>
                      <Link className="shrink-0 text-xs text-primary underline" to="/saved">
                        open
                      </Link>
                    </li>
                  ))}
                  {data.recent.conversations.slice(0, 3).map((conversation) => (
                    <li key={conversation.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span aria-hidden="true" className="text-primary">
                          <Sparkles className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-ink">{conversation.title}</span>
                          <span className="block text-xs text-subtle">
                            {conversation.messageCount} message{conversation.messageCount === 1 ? '' : 's'} ·{' '}
                            {formatRelative(conversation.updatedAt)}
                          </span>
                        </span>
                      </span>
                      <Link className="shrink-0 text-xs text-primary underline" to={`/assistant?c=${conversation.id}`}>
                        reopen
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>

        {/* ------------------------------------------------------------- Sidebar */}
        <div className="space-y-5">
          <Card tone="quiet">
            <CardHeader
              icon={<Sparkles className="size-5" />}
              title="AI study assistant"
              description={
                data.ai.live
                  ? `Connected to ${data.ai.label} (${data.ai.model}).`
                  : 'Running in demo mode: answers come from local study helpers, not a live model.'
              }
              level={3}
            />
            <div className="mt-4 space-y-2">
              <LinkButton to="/assistant?mode=explain" block variant="outline" size="sm">
                Explain a concept
              </LinkButton>
              <LinkButton to="/assistant?mode=flashcards" block variant="outline" size="sm">
                Make flashcards
              </LinkButton>
              <LinkButton to="/assistant?mode=quiz" block variant="outline" size="sm">
                Quiz me
              </LinkButton>
            </div>
            {!data.ai.live ? (
              <p className="mt-3 text-xs text-subtle">
                A live model is not configured on this server. Answers are still useful — they are built locally from
                your own text and labelled as such.
              </p>
            ) : null}
          </Card>

          <Card tone="quiet">
            <CardHeader
              icon={<Music className="size-5" />}
              title="Study With Music"
              description="Soundscapes that actually play, or silence if you prefer."
              level={3}
            />
            <div className="mt-4 flex flex-wrap gap-2">
              {['deep-focus', 'rainy-study-day', 'soft-morning', 'silence'].map((preset) => (
                <LinkButton
                  key={preset}
                  to={`/music?preset=${preset}`}
                  variant="outline"
                  size="sm"
                  className="capitalize"
                >
                  {preset.replace(/-/g, ' ')}
                </LinkButton>
              ))}
            </div>
          </Card>

          <Card tone="quiet">
            <CardHeader
              icon={<HeartPulse className="size-5" />}
              title="Mood check-in"
              description="Optional, private and never a test."
              level={3}
            />
            <div className="mt-4">
              {data.mood.checkedInToday && data.mood.latest ? (
                <div className="flex items-center gap-3 rounded-control border border-line bg-surface px-3.5 py-3">
                  <MoodGlyph mood={data.mood.latest.mood} className="text-primary" />
                  <div className="min-w-0">
                    <p className="text-sm text-ink">
                      You checked in as <strong className="font-medium">{moodLabel(data.mood.latest.mood)}</strong>
                    </p>
                    <p className="text-xs text-subtle">Checked in {formatRelative(data.mood.latest.createdAt)}</p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  Checking in is entirely optional. If you would rather not, that is a valid choice.
                </p>
              )}
              <LinkButton to="/mood" variant="outline" size="sm" className="mt-3" block>
                {data.mood.checkedInToday ? 'Open mood & wellbeing' : 'Check in, if you like'}
              </LinkButton>
            </div>
          </Card>

          <Card tone="quiet">
            <CardHeader
              icon={<Clock className="size-5" />}
              title="This week"
              description="From your finished sessions only."
              level={3}
            />
            {data.weekly.sessions === 0 ? (
              <p className="mt-4 text-sm text-muted">
                No finished sessions yet this week. That is simply a fact, not a verdict.
              </p>
            ) : (
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-subtle">Studied</dt>
                  <dd className="font-display text-lg font-semibold text-ink">
                    {formatDuration(data.weekly.minutes)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-subtle">Sessions</dt>
                  <dd className="font-display text-lg font-semibold text-ink">{data.weekly.sessions}</dd>
                </div>
                <div>
                  <dt className="text-xs text-subtle">Tasks done</dt>
                  <dd className="font-display text-lg font-semibold text-ink">{data.weekly.tasksCompleted}</dd>
                </div>
                <div>
                  <dt className="text-xs text-subtle">Active days</dt>
                  <dd className="font-display text-lg font-semibold text-ink">
                    {data.weekly.activeDays}
                    <span className="text-sm font-normal text-subtle">/7</span>
                  </dd>
                </div>
              </dl>
            )}
            <LinkButton to="/progress" variant="ghost" size="sm" className="mt-3">
              See full progress
            </LinkButton>
          </Card>

          {data.suggestions.length > 0 ? (
            <Card tone="accent">
              <CardHeader title="A few gentle suggestions" level={3} />
              <ul className="mt-3 space-y-2.5">
                {data.suggestions.map((suggestion) => (
                  <li key={suggestion.id}>
                    <Link
                      className="block rounded-control border border-line bg-surface px-3.5 py-2.5 transition-colors hover:border-primary-soft"
                      to={suggestion.href}
                    >
                      <span className="block text-sm font-medium text-ink">{suggestion.label}</span>
                      <span className="block text-xs text-subtle">{suggestion.description}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
