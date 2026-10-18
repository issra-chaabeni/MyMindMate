import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Clock, LineChart, Sparkles, Target, Trash2, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge, Card, CardHeader, EmptyState, Skeleton } from '../../components/ui/card';
import { Button, IconButton } from '../../components/ui/button';
import { SegmentedControl, Toggle } from '../../components/ui/controls';
import { Field, Select, TextInput } from '../../components/ui/field';
import { ErrorState, ProgressBar } from '../../components/ui/feedback';
import { ConfirmDialog, Modal } from '../../components/ui/overlay';
import { api, ApiError } from '../../lib/api';
import { formatDuration, formatRelative } from '../../lib/utils';
import { useAuth } from '../../providers/AuthProvider';
import type { StudyGoal } from '../../types/api';

export function ProgressPage() {
  const { user, setUser } = useAuth();
  const queryClient = useQueryClient();
  const [days, setDays] = useState('7');
  const [goalOpen, setGoalOpen] = useState(false);
  const [deletingGoal, setDeletingGoal] = useState<StudyGoal | null>(null);

  const progress = useQuery({
    queryKey: ['progress', days],
    queryFn: () => api.progress.get(Number(days)),
    staleTime: 20_000,
  });

  const goals = useQuery({ queryKey: ['goals'], queryFn: () => api.progress.goals(), staleTime: 30_000 });

  const removeGoal = useMutation({
    mutationFn: (id: string) => api.progress.removeGoal(id),
    onSuccess: () => {
      toast.success('Goal removed.');
      void queryClient.invalidateQueries({ queryKey: ['goals'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'That goal could not be removed.'),
  });

  const updateReminders = useMutation({
    mutationFn: (show: boolean) => api.profile.preferences({ showProgressReminders: show }),
    onSuccess: ({ user: updated }) => {
      setUser(updated);
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: () => toast.error('That preference could not be saved.'),
  });

  if (progress.isLoading) {
    return (
      <>
        <PageHeader eyebrow="My progress" title="Your progress" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24" />
          ))}
        </div>
      </>
    );
  }

  if (progress.isError || !progress.data) {
    return (
      <>
        <PageHeader eyebrow="My progress" title="Your progress" />
        <ErrorState
          title="We could not load your progress"
          description="Your records are safe. This is only a loading problem."
          onRetry={() => void progress.refetch()}
        />
      </>
    );
  }

  const data = progress.data;
  const hasData = data.totals.sessions > 0 || data.totals.tasksCompleted > 0;

  return (
    <>
      <PageHeader
        eyebrow="My progress"
        title="Your progress"
        description="Every number below comes from sessions and tasks you actually recorded. Nothing is estimated, sampled or padded."
        action={
          <SegmentedControl
            label="Time range"
            value={days}
            onChange={setDays}
            options={[
              { value: '7', label: '7 days' },
              { value: '30', label: '30 days' },
              { value: '90', label: '90 days' },
            ]}
          />
        }
      />

      {/* ------------------------------------------------------------- Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={<Clock className="size-4" />}
          label="Study time"
          value={formatDuration(data.totals.minutes)}
          hint={`${data.totals.sessions} session(s) in ${data.rangeDays} days`}
        />
        <StatCard
          icon={<TrendingUp className="size-4" />}
          label="Tasks completed"
          value={String(data.totals.tasksCompleted)}
          hint={`${data.totals.tasksOpen} still open — no penalty either way`}
        />
        <StatCard
          icon={<Calendar className="size-4" />}
          label="Active days"
          value={`${data.totals.activeDays}/${data.rangeDays}`}
          hint="Days with at least one finished session"
        />
        <StatCard
          icon={<LineChart className="size-4" />}
          label="Average session"
          value={data.totals.averageSessionMinutes ? `${data.totals.averageSessionMinutes} min` : '—'}
          hint="Across completed sessions only"
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {/* ------------------------------------------------------------ Chart */}
          <Card>
            <CardHeader
              icon={<LineChart className="size-5" />}
              title="Study time by day"
              description="Minutes from completed and stopped-early sessions. Charts appear only because these numbers are real."
            />
            <div className="mt-5">
              {!hasData ? (
                <EmptyState
                  tone="quiet"
                  title="No sessions recorded yet"
                  description="Once you finish a focus session this chart fills in. Until then there is nothing honest to plot."
                />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.daily} margin={{ top: 4, right: 8, bottom: 4, left: -18 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                        tickFormatter={(value: string) =>
                          new Date(value).toLocaleDateString(undefined, { weekday: 'short' })
                        }
                        axisLine={{ stroke: 'var(--border)' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <ChartTooltip
                        contentStyle={{
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                          borderRadius: 12,
                          fontSize: 12,
                          color: 'var(--text)',
                        }}
                        formatter={(value: unknown) => [`${value} min studied`, '']}
                        labelFormatter={(label: unknown) =>
                          typeof label === 'string' ? new Date(label).toDateString() : String(label ?? '')
                        }
                      />
                      <Bar dataKey="minutes" radius={[6, 6, 0, 0]}>
                        {data.daily.map((point) => (
                          <Cell key={point.date} fill={point.minutes > 0 ? 'var(--primary)' : 'var(--surface-2)'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </Card>

          {/* ----------------------------------------------------------- Recent */}
          <Card>
            <CardHeader
              icon={<Clock className="size-5" />}
              title="Recent study activity"
              description="Newest first. Sessions you stopped early are shown as they happened."
            />
            <div className="mt-4">
              {data.recent.length === 0 ? (
                <EmptyState tone="quiet" title="Nothing recorded yet" description="Your first session will appear here." />
              ) : (
                <ul className="space-y-2">
                  {data.recent.map((session) => (
                    <li
                      key={session.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line px-3.5 py-2.5 text-sm"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-ink">{session.taskTitle ?? session.subject ?? 'Free study session'}</span>
                        <span className="block text-xs text-subtle">
                          {formatRelative(session.startedAt)} · planned {session.plannedMinutes} min
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        <Badge tone={session.status === 'completed' ? 'success' : 'warning'}>
                          {session.status === 'abandoned' ? 'stopped early' : session.status}
                        </Badge>
                        <span className="text-xs text-muted">{formatDuration(session.minutes)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>

        {/* ------------------------------------------------------------ Sidebar */}
        <div className="space-y-5">
          <Card tone="quiet">
            <CardHeader
              icon={<Target className="size-5" />}
              title="Personal goals"
              description="Optional. A direction to head in, never a debt to repay."
              action={
                <IconButton label="Add a goal" size="sm" onClick={() => setGoalOpen(true)}>
                  <Sparkles aria-hidden className="size-4" />
                </IconButton>
              }
            />
            <div className="mt-4 space-y-4">
              {data.goals.weeklyMinutes ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-ink">Weekly study time</span>
                    <span className="text-muted">
                      {formatDuration(data.goals.weeklyMinutes.progress)} / {formatDuration(data.goals.weeklyMinutes.target)}
                    </span>
                  </div>
                  <ProgressBar
                    value={data.goals.weeklyMinutes.progress}
                    max={data.goals.weeklyMinutes.target}
                    label="Weekly study time goal"
                    tone={data.goals.weeklyMinutes.met ? 'success' : 'primary'}
                  />
                </div>
              ) : null}

              {data.goals.weeklySessions ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-ink">Sessions per week</span>
                    <span className="text-muted">
                      {data.goals.weeklySessions.progress} / {data.goals.weeklySessions.target}
                    </span>
                  </div>
                  <ProgressBar
                    value={data.goals.weeklySessions.progress}
                    max={data.goals.weeklySessions.target}
                    label="Weekly sessions goal"
                    tone={data.goals.weeklySessions.met ? 'success' : 'primary'}
                  />
                </div>
              ) : null}

              {!data.goals.weeklyMinutes && !data.goals.weeklySessions ? (
                <p className="text-sm text-muted">
                  No goals set. Plenty of students prefer it that way — you can add one whenever it feels useful.
                </p>
              ) : null}

              {(goals.data?.goals.length ?? 0) > 0 ? (
                <ul className="space-y-2 border-t border-line pt-4">
                  {(goals.data?.goals ?? []).map((goal) => (
                    <li key={goal.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-muted">
                        {goal.kind === 'weekly_minutes'
                          ? `Weekly: ${formatDuration(goal.targetValue)}`
                          : goal.kind === 'weekly_sessions'
                            ? `Weekly: ${goal.targetValue} session(s)`
                            : `${goal.subject ?? 'Subject'}: ${formatDuration(goal.targetValue)}`}
                      </span>
                      <IconButton label="Delete this goal" size="sm" onClick={() => setDeletingGoal(goal)}>
                        <Trash2 aria-hidden className="size-4" />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Card>

          <Card>
            <CardHeader title="Subjects studied" description="From completed sessions in this range." level={3} />
            <div className="mt-4">
              {data.subjects.length === 0 ? (
                <p className="text-sm text-muted">No completed sessions in this range yet.</p>
              ) : (
                <ul className="space-y-3">
                  {data.subjects.map((subject) => (
                    <li key={subject.subject} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-ink">{subject.subject}</span>
                        <span className="text-muted">
                          {formatDuration(subject.minutes)} · {subject.sessions} session(s)
                        </span>
                      </div>
                      <ProgressBar
                        value={subject.minutes}
                        max={Math.max(...data.subjects.map((entry) => entry.minutes), 1)}
                        label={`Time spent on ${subject.subject}`}
                        tone="accent"
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card tone="quiet">
            <CardHeader title="Progress reminders" level={3} />
            <Toggle
              checked={user?.preferences.showProgressReminders ?? true}
              onChange={(value) => updateReminders.mutate(value)}
              label="Show gentle suggestions on my dashboard"
              description="Turn this off and the dashboard keeps only the facts. There are never punitive streak warnings."
            />
          </Card>
        </div>
      </div>

      <GoalDialog
        open={goalOpen}
        subjects={user?.subjects ?? data.subjects.map((entry) => entry.subject)}
        onClose={() => setGoalOpen(false)}
        onSaved={() => {
          setGoalOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['goals'] });
          void queryClient.invalidateQueries({ queryKey: ['progress'] });
          void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingGoal)}
        onOpenChange={(open) => (!open ? setDeletingGoal(null) : undefined)}
        title="Remove this goal?"
        description="Your recorded study time stays exactly as it is."
        confirmLabel="Remove goal"
        onConfirm={async () => {
          if (deletingGoal) await removeGoal.mutateAsync(deletingGoal.id);
          setDeletingGoal(null);
        }}
      />
    </>
  );
}

function StatCard({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint: string }) {
  return (
    <Card>
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-subtle">
        <span aria-hidden="true" className="text-primary">
          {icon}
        </span>
        {label}
      </div>
      <p className="mt-2 font-display text-2xl font-semibold text-ink">{value}</p>
      <p className="mt-1 text-xs text-subtle">{hint}</p>
    </Card>
  );
}

function GoalDialog({
  open,
  subjects,
  onClose,
  onSaved,
}: {
  open: boolean;
  subjects: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [kind, setKind] = useState<'weekly_minutes' | 'weekly_sessions' | 'subject_minutes'>('weekly_minutes');
  const [target, setTarget] = useState('120');
  const [subject, setSubject] = useState(subjects[0] ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const value = Number(target);
    if (!Number.isFinite(value) || value < 1) {
      setError('Enter a target of at least 1.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.progress.createGoal({
        kind,
        targetValue: value,
        subject: kind === 'subject_minutes' ? subject || undefined : undefined,
      });
      toast.success('Goal saved. Remember it is a direction, not a requirement.');
      onSaved();
    } catch (saveError) {
      setError(saveError instanceof ApiError ? saveError.message : 'That goal could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => (!next ? onClose() : undefined)}
      title="Add a personal goal"
      description="Goals are optional and never shown as a failure if you miss them."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            Save goal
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

        <Field label="Type of goal">
          {({ id }) => (
            <Select
              id={id}
              value={kind}
              onChange={(event) => {
                const value = event.target.value as typeof kind;
                setKind(value);
                setTarget(value === 'weekly_sessions' ? '4' : '120');
              }}
            >
              <option value="weekly_minutes">Minutes per week</option>
              <option value="weekly_sessions">Sessions per week</option>
              <option value="subject_minutes">Minutes on one subject</option>
            </Select>
          )}
        </Field>

        {kind === 'subject_minutes' ? (
          <Field label="Subject">
            {({ id }) => (
              <TextInput
                id={id}
                value={subject}
                list="goal-subjects"
                placeholder="e.g. Biology"
                onChange={(event) => setSubject(event.target.value)}
              />
            )}
          </Field>
        ) : null}

        <datalist id="goal-subjects">
          {subjects.map((entry) => (
            <option key={entry} value={entry} />
          ))}
        </datalist>

        <Field label={kind === 'weekly_sessions' ? 'Sessions per week' : 'Minutes'}>
          {({ id }) => (
            <TextInput
              id={id}
              type="number"
              min={1}
              max={10000}
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            />
          )}
        </Field>
      </div>
    </Modal>
  );
}
