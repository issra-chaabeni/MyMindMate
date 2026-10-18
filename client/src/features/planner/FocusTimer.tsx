import { Coffee, Pause, Play, Square, Timer as TimerIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge, Card, CardHeader } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Alert, ProgressBar } from '../../components/ui/feedback';
import { SegmentedControl, RangeSlider } from '../../components/ui/controls';
import { Field, TextArea } from '../../components/ui/field';
import { formatClock } from '../../lib/utils';
import { api, ApiError } from '../../lib/api';
import type { StudySession } from '../../types/api';

const PRESETS = [15, 25, 45];

interface LocalTimerState {
  sessionId: string;
  /** Milliseconds of paused time accumulated across reloads. */
  pausedMs: number;
  pausedAt: number | null;
}

const STORAGE_KEY = 'mindmate.timer';

function readTimerState(): LocalTimerState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalTimerState) : null;
  } catch {
    return null;
  }
}

function writeTimerState(state: LocalTimerState | null) {
  try {
    if (state) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage is a convenience */
  }
}

export interface FocusTimerProps {
  session: StudySession | null;
  onSessionChange: (session: StudySession | null) => void;
  /** Optional task link for the session that is about to start. */
  pendingTask?: { id: string; title: string; subject: string | null; estimatedMinutes: number | null } | null;
  onFinished?: () => void;
  defaultMinutes?: number;
  defaultBreakMinutes?: number;
}

/**
 * The timer is derived from wall-clock time, not from a counter that ticks in
 * the background. That means navigating to another page or refreshing the tab
 * does not lose or inflate the session.
 *
 * When the planned time is up, the session is *not* marked complete: the student
 * confirms whether they actually did the work they intended.
 */
export function FocusTimer({
  session,
  onSessionChange,
  pendingTask,
  onFinished,
  defaultMinutes = 25,
  defaultBreakMinutes = 5,
}: FocusTimerProps) {
  const [plannedMinutes, setPlannedMinutes] = useState(defaultMinutes);
  const [customMinutes, setCustomMinutes] = useState(defaultMinutes);
  const [breakMinutes] = useState(defaultBreakMinutes);
  const [pausedMs, setPausedMs] = useState(0);
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [notes, setNotes] = useState('');
  const [focusRating, setFocusRating] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [onBreak, setOnBreak] = useState(false);
  const [breakEndsAt, setBreakEndsAt] = useState<number | null>(null);
  const restoredRef = useRef(false);

  // Tick once a second only while a session is running.
  useEffect(() => {
    if (!session || pausedAt !== null) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [session, pausedAt]);

  // Restore timer state (including pause accounting) after a refresh.
  useEffect(() => {
    if (!session || restoredRef.current) return;
    restoredRef.current = true;
    const stored = readTimerState();
    if (stored && stored.sessionId === session.id) {
      setPausedMs(stored.pausedMs);
      setPausedAt(stored.pausedAt);
    } else {
      writeTimerState({ sessionId: session.id, pausedMs: 0, pausedAt: null });
    }
    setPlannedMinutes(session.plannedMinutes);
  }, [session]);

  useEffect(() => {
    if (!session) restoredRef.current = false;
  }, [session]);

  const elapsedSeconds = useMemo(() => {
    if (!session) return 0;
    const start = new Date(session.startedAt).getTime();
    const livePause = pausedAt ? now - pausedAt : 0;
    const total = (now - start - pausedMs - livePause) / 1000;
    return Math.max(0, Math.floor(total));
  }, [session, now, pausedMs, pausedAt]);

  const plannedSeconds = (session?.plannedMinutes ?? plannedMinutes) * 60;
  const remaining = Math.max(0, plannedSeconds - elapsedSeconds);
  const finished = Boolean(session) && remaining === 0;

  const start = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const created = await api.sessions.start({
        taskId: pendingTask?.id ?? null,
        subject: pendingTask?.subject ?? undefined,
        plannedMinutes: plannedMinutes,
      });
      writeTimerState({ sessionId: created.id, pausedMs: 0, pausedAt: null });
      setPausedMs(0);
      setPausedAt(null);
      setNotes('');
      setFocusRating(null);
      setOnBreak(false);
      setBreakEndsAt(null);
      onSessionChange(created);
      toast.success('Session started. The soundscape keeps playing while you work.');
    } catch (startError) {
      setError(startError instanceof ApiError ? startError.message : 'That session could not be started.');
    } finally {
      setBusy(false);
    }
  }, [onSessionChange, pendingTask, plannedMinutes]);

  const togglePause = useCallback(() => {
    if (!session) return;
    if (pausedAt === null) {
      const stamp = Date.now();
      setPausedAt(stamp);
      writeTimerState({ sessionId: session.id, pausedMs, pausedAt: stamp });
    } else {
      const extra = Date.now() - pausedAt;
      const total = pausedMs + extra;
      setPausedMs(total);
      setPausedAt(null);
      writeTimerState({ sessionId: session.id, pausedMs: total, pausedAt: null });
    }
  }, [pausedAt, pausedMs, session]);

  /** Finishes the session. Completion is always the student's own decision. */
  const finish = useCallback(
    async (status: 'completed' | 'abandoned', markTaskDone = false) => {
      if (!session) return;
      setBusy(true);
      setError(null);
      try {
        await api.sessions.finish(session.id, {
          status,
          actualMinutes: Math.max(status === 'completed' ? 1 : 0, Math.round(elapsedSeconds / 60)),
          completionConfirmed: status === 'completed',
          focusRating,
          notes: notes.trim() || undefined,
          markTaskDone,
        });
        writeTimerState(null);
        onSessionChange(null);
        setPausedAt(null);
        setPausedMs(0);
        onFinished?.();
        toast.success(
          status === 'completed'
            ? `Session recorded: ${formatClock(elapsedSeconds)} of focused time.`
            : 'Session recorded as stopped early. That is still time you spent.',
        );
      } catch (finishError) {
        setError(finishError instanceof ApiError ? finishError.message : 'That session could not be saved.');
      } finally {
        setBusy(false);
      }
    },
    [elapsedSeconds, focusRating, notes, onFinished, onSessionChange, session],
  );

  const startBreak = () => {
    setOnBreak(true);
    setBreakEndsAt(Date.now() + breakMinutes * 60_000);
  };

  const breakRemaining = breakEndsAt ? Math.max(0, Math.floor((breakEndsAt - now) / 1000)) : 0;

  useEffect(() => {
    if (!onBreak || !breakEndsAt) return;
    if (breakRemaining > 0) return;
    setOnBreak(false);
    setBreakEndsAt(null);
    toast.info('Break over — whenever you are ready, not before.');
  }, [breakRemaining, onBreak, breakEndsAt]);

  // ---------------------------------------------------------------- No session
  if (!session) {
    return (
      <Card id="focus-timer">
        <CardHeader
          icon={<TimerIcon className="size-5" />}
          title="Start a focus session"
          description="A real timer that keeps counting accurately even if you navigate away or refresh the page."
        />

        {error ? (
          <Alert tone="danger" className="mt-4" role="alert">
            {error}
          </Alert>
        ) : null}

        {pendingTask ? (
          <p className="mt-4 rounded-control border border-line bg-surface-2 px-3.5 py-2.5 text-sm text-ink">
            Starting on: <strong className="font-medium">{pendingTask.title}</strong>
            {pendingTask.estimatedMinutes ? ` · suggested ${pendingTask.estimatedMinutes} min` : ''}
          </p>
        ) : null}

        <div className="mt-5 space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-medium text-ink">Session length</p>
            <SegmentedControl
              label="Session length"
              value={String(plannedMinutes)}
              onChange={(value) => {
                setPlannedMinutes(Number(value));
                setCustomMinutes(Number(value));
              }}
              options={[
                ...PRESETS.map((minutes) => ({ value: String(minutes), label: `${minutes} min` })),
                ...(PRESETS.includes(customMinutes) ? [] : [{ value: String(customMinutes), label: `${customMinutes} min` }]),
              ]}
            />
          </div>

          <RangeSlider
            label="Custom length"
            value={customMinutes}
            min={5}
            max={120}
            step={5}
            onChange={(value) => setCustomMinutes(value)}
            format={(value) => `${value} min`}
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void start()} loading={busy} icon={<Play aria-hidden className="size-4" />}>
              Start a {customMinutes} min session
            </Button>
            {plannedMinutes !== customMinutes ? (
              <Button variant="ghost" onClick={() => setPlannedMinutes(customMinutes)}>
                Reset to {plannedMinutes} min
              </Button>
            ) : null}
          </div>

          <p className="text-xs text-subtle">
            Nothing is completed automatically when the timer ends. You decide whether the work is done.
          </p>
        </div>
      </Card>
    );
  }

  // ------------------------------------------------------------- Running state
  const progress = plannedSeconds === 0 ? 0 : (elapsedSeconds / plannedSeconds) * 100;

  return (
    <Card id="focus-timer" tone={finished ? 'accent' : 'default'}>
      <CardHeader
        icon={<TimerIcon className="size-5" />}
        title={finished ? 'Time is up' : pausedAt ? 'Paused' : 'Focusing'}
        description={
          session.task?.title
            ? `Working on ${session.task.title}`
            : session.subject
              ? `Working on ${session.subject}`
              : 'Free study session'
        }
        action={
          <Badge tone={finished ? 'success' : pausedAt ? 'warning' : 'primary'}>
            {finished ? 'finished' : pausedAt ? 'paused' : 'running'}
          </Badge>
        }
      />

      {error ? (
        <Alert tone="danger" className="mt-4" role="alert">
          {error}
        </Alert>
      ) : null}

      <div className="mt-5 space-y-4">
        <div className="text-center">
          <p className="font-display text-5xl font-semibold tabular-nums text-ink" aria-live="off">
            {formatClock(remaining)}
          </p>
          <p className="mt-1 text-sm text-subtle">
            {formatClock(elapsedSeconds)} focused of {session.plannedMinutes} min planned
            {pausedMs > 0 ? ' · pauses excluded' : ''}
          </p>
        </div>

        <ProgressBar value={progress} max={100} label="Session progress" tone={finished ? 'success' : 'primary'} />

        {onBreak ? (
          <Alert tone="accent" title="On a break">
            {formatClock(breakRemaining)} left of your {breakMinutes}-minute break. Nothing is being timed against you.
          </Alert>
        ) : null}

        {finished ? (
          <Alert tone="success" title="The timer finished — but did you finish what you set out to do?">
            Only mark it complete if it is genuinely done. Stopping here is a perfectly good answer too.
          </Alert>
        ) : null}

        <div className="flex flex-wrap items-center justify-center gap-2">
          {!finished ? (
            <Button
              variant={pausedAt ? 'primary' : 'outline'}
              onClick={togglePause}
              icon={pausedAt ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
            >
              {pausedAt ? 'Resume' : 'Pause'}
            </Button>
          ) : null}
          {!onBreak ? (
            <Button variant="ghost" onClick={startBreak} icon={<Coffee aria-hidden className="size-4" />}>
              Take a {breakMinutes} min break
            </Button>
          ) : null}
          {finished ? (
            <>
              <Button
                loading={busy}
                onClick={() => void finish('completed', Boolean(session.taskId))}
                icon={<Square aria-hidden className="size-4" />}
              >
                Yes, I completed it
              </Button>
              <Button variant="outline" loading={busy} onClick={() => void finish('abandoned')}>
                Not finished — record it anyway
              </Button>
            </>
          ) : (
            <Button variant="ghost" loading={busy} onClick={() => void finish('abandoned')}>
              Stop and record
            </Button>
          )}
        </div>

        {finished ? (
          <div className="space-y-3 border-t border-line pt-4">
            <Field label="How focused did that feel? (optional)">
              {() => (
                <SegmentedControl
                  label="Focus rating"
                  size="sm"
                  value={focusRating ? String(focusRating) : 'none'}
                  onChange={(value) => setFocusRating(value === 'none' ? null : Number(value))}
                  options={[
                    { value: 'none', label: 'Skip' },
                    ...[1, 2, 3, 4, 5].map((rating) => ({ value: String(rating), label: String(rating) })),
                  ]}
                />
              )}
            </Field>
            <Field
              label="Anything worth noting? (optional)"
              hint="Private to your account. Never sent to the AI provider."
            >
              {({ id }) => (
                <TextArea
                  id={id}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="e.g. The first half went well; the last paragraph still feels unclear."
                  className="min-h-20"
                />
              )}
            </Field>
          </div>
        ) : (
          <p className="text-center text-xs text-subtle">
            Stopping early records the time you actually spent. It is not treated as a failure anywhere in the app.
          </p>
        )}
      </div>
    </Card>
  );
}
