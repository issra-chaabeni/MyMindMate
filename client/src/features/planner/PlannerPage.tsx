import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  Check,
  Clock,
  ListTodo,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Card, CardHeader, EmptyState } from '../../components/ui/card';
import { Button, IconButton } from '../../components/ui/button';
import { SegmentedControl } from '../../components/ui/controls';
import { Field, Select, TextArea, TextInput } from '../../components/ui/field';
import { ErrorState, LoadingPage, Spinner } from '../../components/ui/feedback';
import { ConfirmDialog, Modal } from '../../components/ui/overlay';
import { api, ApiError } from '../../lib/api';
import { daysUntil, formatDuration, formatRelative, formatShortDate } from '../../lib/utils';
import { useAuth } from '../../providers/AuthProvider';
import type { StudySession, StudyTask, TaskPriority, TaskStatus } from '../../types/api';
import { FocusTimer } from './FocusTimer';

type Filter = 'open' | 'today' | 'done' | 'all';

export function PlannerPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();

  const [filter, setFilter] = useState<Filter>('open');
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [editing, setEditing] = useState<StudyTask | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<StudyTask | null>(null);
  const [activeSession, setActiveSession] = useState<StudySession | null>(null);
  const [pendingTask, setPendingTask] = useState<StudyTask | null>(null);

  const startMinutes = params.get('start');

  const tasks = useQuery({
    queryKey: ['tasks', { filter, search, subjectFilter }],
    queryFn: () =>
      api.tasks.list({
        status: filter === 'open' || filter === 'today' ? 'open' : filter === 'done' ? 'done' : undefined,
        search: search || undefined,
        subject: subjectFilter || undefined,
        sort: 'dueDate',
        limit: 100,
      }),
    staleTime: 15_000,
  });

  const sessions = useQuery({
    queryKey: ['sessions', { limit: 12 }],
    queryFn: () => api.sessions.list({ limit: 12 }),
    staleTime: 15_000,
  });

  // Recover a running timer after a refresh or a navigation.
  const activeQuery = useQuery({
    queryKey: ['session', 'active'],
    queryFn: () => api.sessions.active(),
    staleTime: 0,
  });

  useEffect(() => {
    if (activeQuery.data?.session && !activeSession) setActiveSession(activeQuery.data.session);
  }, [activeQuery.data, activeSession]);

  const subjects = (tasks.data?.meta.subjects as string[] | undefined) ?? user?.subjects ?? [];

  const { today, rest } = useMemo(() => {
    const items = tasks.data?.items ?? [];
    if (filter === 'today') {
      const todayItems = items.filter((task) => daysUntil(task.dueDate) === 0);
      return { today: todayItems, rest: [] as StudyTask[] };
    }
    return { today: [] as StudyTask[], rest: items };
  }, [filter, tasks.data]);

  const complete = useMutation({
    mutationFn: (task: StudyTask) =>
      api.tasks.update(task.id, { status: task.status === 'done' ? 'todo' : 'done' }),
    onSuccess: (task) => {
      toast.success(task.status === 'done' ? 'Marked as done.' : 'Moved back to open.');
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'That task could not be updated.'),
  });

  const removeTask = useMutation({
    mutationFn: (task: StudyTask) => api.tasks.remove(task.id),
    onSuccess: () => {
      toast.success('Task deleted.');
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'That task could not be deleted.'),
  });

  const beginWithTask = (task: StudyTask | null) => {
    setPendingTask(task);
    document.getElementById('focus-timer')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // `?start=` opens the timer immediately (used by the dashboard quick start).
  useEffect(() => {
    if (startMinutes && !activeSession) {
      document.getElementById('focus-timer')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [startMinutes, activeSession]);

  const updateParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  if (tasks.isLoading && !tasks.data) return <LoadingPage />;

  return (
    <>
      <PageHeader
        eyebrow="Study planner"
        title="Your study plan"
        description="Tasks, estimates and a focus timer. Nothing here is scored, and moving a date is not a failure."
        action={
          <Button onClick={() => setCreating(true)} icon={<Plus aria-hidden className="size-4" />}>
            New task
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card>
            <div className="flex flex-wrap items-center gap-3">
              <SegmentedControl
                label="Filter tasks"
                value={filter}
                onChange={(value) => setFilter(value)}
                options={[
                  { value: 'open', label: 'Open' },
                  { value: 'today', label: 'Due today' },
                  { value: 'done', label: 'Done' },
                  { value: 'all', label: 'All' },
                ]}
              />
              <div className="relative min-w-48 flex-1">
                <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
                <label className="sr-only" htmlFor="task-search">
                  Search tasks
                </label>
                <TextInput
                  id="task-search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search tasks"
                  className="ps-10"
                />
              </div>
              <div className="min-w-40">
                <label className="sr-only" htmlFor="task-subject">
                  Filter by subject
                </label>
                <Select
                  id="task-subject"
                  value={subjectFilter}
                  onChange={(event) => setSubjectFilter(event.target.value)}
                >
                  <option value="">All subjects</option>
                  {subjects.map((subject) => (
                    <option key={subject} value={subject}>
                      {subject}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </Card>

          {tasks.isError ? (
            <ErrorState
              title="We could not load your tasks"
              description="Your tasks are safe. This is only a loading problem."
              onRetry={() => void tasks.refetch()}
            />
          ) : null}

          {filter === 'today' ? (
            <TaskGroup
              title="Due today"
              tasks={today}
              onEdit={setEditing}
              onDelete={setDeleting}
              onComplete={(task) => complete.mutate(task)}
              onStart={beginWithTask}
              emptyLabel="Nothing is due today. That is allowed."
            />
          ) : (
            <TaskGroup
              title={filter === 'done' ? 'Completed' : filter === 'all' ? 'All tasks' : 'Open tasks'}
              tasks={tasks.data?.items ?? rest}
              onEdit={setEditing}
              onDelete={setDeleting}
              onComplete={(task) => complete.mutate(task)}
              onStart={beginWithTask}
              emptyLabel={
                filter === 'done'
                  ? 'No completed tasks yet in this view.'
                  : search || subjectFilter
                    ? 'No tasks match that search. Try clearing a filter.'
                    : 'No open tasks. Create one small task to start with.'
              }
            />
          )}

          <Card>
            <CardHeader
              icon={<Clock className="size-5" />}
              title="Recent sessions"
              description="Every session you recorded, including the ones you stopped early."
            />
            <div className="mt-4">
              {sessions.isLoading ? (
                <Spinner label="Loading your sessions…" />
              ) : (sessions.data?.items.length ?? 0) === 0 ? (
                <EmptyState
                  tone="quiet"
                  title="No sessions yet"
                  description="Start the timer on the right and your first session will appear here."
                />
              ) : (
                <ul className="space-y-2">
                  {(sessions.data?.items ?? []).slice(0, 8).map((session) => (
                    <li
                      key={session.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line px-3.5 py-2.5 text-sm"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-ink">
                          {session.task?.title ?? session.subject ?? 'Free study session'}
                        </span>
                        <span className="block text-xs text-subtle">
                          {formatRelative(session.endedAt ?? session.startedAt)} · planned {session.plannedMinutes} min
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        <Badge
                          tone={
                            session.status === 'completed' ? 'success' : session.status === 'active' ? 'primary' : 'warning'
                          }
                        >
                          {session.status === 'abandoned' ? 'stopped early' : session.status}
                        </Badge>
                        <span className="text-xs text-muted">
                          {session.actualMinutes !== null ? formatDuration(session.actualMinutes) : '—'}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <FocusTimer
            session={activeSession}
            onSessionChange={(session) => {
              setActiveSession(session);
              if (!session) {
                updateParam('session', null);
                setPendingTask(null);
              }
            }}
            pendingTask={
              pendingTask
                ? {
                    id: pendingTask.id,
                    title: pendingTask.title,
                    subject: pendingTask.subject,
                    estimatedMinutes: pendingTask.estimatedMinutes,
                  }
                : null
            }
            onFinished={() => {
              setPendingTask(null);
              void queryClient.invalidateQueries({ queryKey: ['sessions'] });
              void queryClient.invalidateQueries({ queryKey: ['tasks'] });
              void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
              void queryClient.invalidateQueries({ queryKey: ['progress'] });
            }}
            defaultMinutes={user?.preferences.preferredStudyMinutes ?? 25}
            defaultBreakMinutes={user?.preferences.preferredBreakMinutes ?? 5}
          />

          <Card tone="quiet">
            <CardHeader
              icon={<Sparkles className="size-5" />}
              title="Task too big?"
              description="Ask the assistant to break it into steps you can actually start."
              level={3}
            />
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                className="inline-flex h-9 items-center rounded-control border border-line-strong bg-surface px-3 text-sm text-ink transition-colors hover:bg-surface-2"
                to={`/assistant?mode=plan${pendingTask?.subject ? `&subject=${encodeURIComponent(pendingTask.subject)}` : ''}`}
              >
                Make a study plan
              </Link>
              <Link
                className="inline-flex h-9 items-center rounded-control px-3 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                to="/assistant?mode=revise"
              >
                Help me revise
              </Link>
            </div>
            <p className="mt-3 text-xs text-subtle">
              Plans the assistant produces are drafts. Edit or shorten anything before saving it.
            </p>
          </Card>
        </div>
      </div>

      <TaskDialog
        open={creating || Boolean(editing)}
        task={editing}
        subjects={subjects}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSaved={() => {
          setCreating(false);
          setEditing(null);
          void queryClient.invalidateQueries({ queryKey: ['tasks'] });
          void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => (!open ? setDeleting(null) : undefined)}
        title="Delete this task?"
        description={deleting ? `“${deleting.title}” will be removed. Sessions you already recorded are kept.` : ''}
        confirmLabel="Delete task"
        onConfirm={async () => {
          if (deleting) await removeTask.mutateAsync(deleting);
          setDeleting(null);
        }}
      />
    </>
  );
}

function TaskGroup({
  title,
  tasks,
  onEdit,
  onDelete,
  onComplete,
  onStart,
  emptyLabel,
}: {
  title: string;
  tasks: StudyTask[];
  onEdit: (task: StudyTask) => void;
  onDelete: (task: StudyTask) => void;
  onComplete: (task: StudyTask) => void;
  onStart: (task: StudyTask) => void;
  emptyLabel: string;
}) {
  return (
    <Card>
      <CardHeader icon={<ListTodo className="size-5" />} title={title} description={`${tasks.length} task(s) in this view`} />
      <div className="mt-4">
        {tasks.length === 0 ? (
          <EmptyState tone="quiet" title="Nothing here" description={emptyLabel} />
        ) : (
          <ul className="space-y-2.5">
            {tasks.map((task) => {
              const due = daysUntil(task.dueDate);
              return (
                <li
                  key={task.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-control border border-line bg-surface-2 px-4 py-3"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <button
                      type="button"
                      onClick={() => onComplete(task)}
                      aria-pressed={task.status === 'done'}
                      aria-label={task.status === 'done' ? `Reopen ${task.title}` : `Mark ${task.title} as done`}
                      className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded border transition-colors ${
                        task.status === 'done'
                          ? 'border-primary bg-primary text-on-primary'
                          : 'border-line-strong hover:border-primary'
                      }`}
                    >
                      {task.status === 'done' ? <Check aria-hidden className="size-3.5" /> : null}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-medium ${
                          task.status === 'done' ? 'text-subtle line-through' : 'text-ink'
                        }`}
                      >
                        {task.title}
                      </p>
                      {task.description ? (
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted">{task.description}</p>
                      ) : null}
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
                        {task.subject ? <span>{task.subject}</span> : null}
                        {task.estimatedMinutes ? (
                          <span className="flex items-center gap-1">
                            <Clock aria-hidden className="size-3" />
                            {formatDuration(task.estimatedMinutes)}
                          </span>
                        ) : null}
                        {task.dueDate ? (
                          <span className="flex items-center gap-1">
                            <Calendar aria-hidden className="size-3" />
                            {formatShortDate(task.dueDate)}
                            {due !== null && task.status !== 'done' ? (
                              <span className={due < 0 ? 'text-warning' : ''}>
                                {due < 0 ? `· ${Math.abs(due)} day(s) ago` : due === 0 ? '· today' : `· in ${due} day(s)`}
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-subtle">no date</span>
                        )}
                        {task.priority === 'high' ? <Badge tone="highlight">higher priority</Badge> : null}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {task.status !== 'done' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<Timer aria-hidden className="size-4" />}
                        onClick={() => onStart(task)}
                      >
                        Focus
                      </Button>
                    ) : null}
                    <IconButton label={`Edit ${task.title}`} size="sm" onClick={() => onEdit(task)}>
                      <Pencil aria-hidden className="size-4" />
                    </IconButton>
                    <IconButton label={`Delete ${task.title}`} size="sm" onClick={() => onDelete(task)}>
                      <Trash2 aria-hidden className="size-4" />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}

function TaskDialog({
  open,
  task,
  subjects,
  onClose,
  onSaved,
}: {
  open: boolean;
  task: StudyTask | null;
  subjects: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState('25');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(task?.title ?? '');
    setDescription(task?.description ?? '');
    setSubject(task?.subject ?? subjects[0] ?? '');
    setDueDate(task?.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : '');
    setEstimatedMinutes(task?.estimatedMinutes ? String(task.estimatedMinutes) : '25');
    setPriority(task?.priority ?? 'normal');
    setStatus(task?.status ?? 'todo');
    setError(null);
  }, [open, task, subjects]);

  const save = async () => {
    if (!title.trim()) {
      setError('Give the task a short title so you know what it is.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || undefined,
        subject: subject.trim() || undefined,
        dueDate: dueDate ? new Date(dueDate).toISOString() : null,
        estimatedMinutes: estimatedMinutes ? Number(estimatedMinutes) : undefined,
        priority,
        status,
      };
      if (task) await api.tasks.update(task.id, payload);
      else await api.tasks.create(payload);
      toast.success(task ? 'Task updated.' : 'Task created.');
      onSaved();
    } catch (saveError) {
      if (saveError instanceof ApiError && saveError.issues.length > 0) {
        setError(saveError.issues[0]!.message);
      } else {
        setError(saveError instanceof ApiError ? saveError.message : 'That task could not be saved.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => (!next ? onClose() : undefined)}
      title={task ? 'Edit task' : 'New study task'}
      description="Keep it specific and small enough to actually start."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            {task ? 'Save changes' : 'Create task'}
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

        <Field label="Task" error={undefined} required>
          {({ id }) => (
            <TextInput
              id={id}
              value={title}
              autoFocus
              maxLength={140}
              placeholder="e.g. Re-read chapter 4 and write 5 questions"
              onChange={(event) => setTitle(event.target.value)}
            />
          )}
        </Field>

        <Field label="Notes (optional)">
          {({ id }) => (
            <TextArea
              id={id}
              value={description}
              placeholder="Anything you want to remember about this task."
              className="min-h-20"
              onChange={(event) => setDescription(event.target.value)}
            />
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Subject" hint="Used to group and filter your tasks.">
            {({ id }) => (
              <>
                <TextInput
                  id={id}
                  value={subject}
                  list="subject-options"
                  maxLength={80}
                  placeholder="e.g. Biology"
                  onChange={(event) => setSubject(event.target.value)}
                />
                <datalist id="subject-options">
                  {subjects.map((entry) => (
                    <option key={entry} value={entry} />
                  ))}
                </datalist>
              </>
            )}
          </Field>

          <Field label="Due date (optional)" hint="Leave empty for a task with no deadline.">
            {({ id }) => (
              <TextInput
                id={id}
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            )}
          </Field>

          <Field label="Estimated time (minutes)">
            {({ id }) => (
              <TextInput
                id={id}
                type="number"
                min={0}
                max={1440}
                value={estimatedMinutes}
                onChange={(event) => setEstimatedMinutes(event.target.value)}
              />
            )}
          </Field>

          <Field label="Priority" hint="Higher priority only affects ordering, nothing else.">
            {({ id }) => (
              <Select id={id} value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority)}>
                <option value="low">Lower</option>
                <option value="normal">Normal</option>
                <option value="high">Higher</option>
              </Select>
            )}
          </Field>
        </div>

        {task ? (
          <Field label="Status">
            {({ id }) => (
              <Select id={id} value={status} onChange={(event) => setStatus(event.target.value as TaskStatus)}>
                <option value="todo">To do</option>
                <option value="in_progress">In progress</option>
                <option value="done">Done</option>
              </Select>
            )}
          </Field>
        ) : null}
      </div>
    </Modal>
  );
}
