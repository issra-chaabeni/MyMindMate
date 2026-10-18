import { ArrowLeft, ArrowRight, Bell, Check, GraduationCap, Palette, Timer, Waves, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Logo } from '../../components/common/Logo';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { SegmentedControl, Toggle } from '../../components/ui/controls';
import { Field, TextInput } from '../../components/ui/field';
import { Alert, ProgressBar } from '../../components/ui/feedback';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../providers/AuthProvider';
import { useAppearance } from '../../providers/AppearanceProvider';
import type { EducationLevel, Language, TextSize, ThemeMode } from '../../types/api';

const SUBJECT_SUGGESTIONS = [
  'Mathematics',
  'Biology',
  'Chemistry',
  'Physics',
  'History',
  'Literature',
  'Languages',
  'Computer science',
  'Economics',
  'Statistics',
];

const AUDIO_CATEGORIES = [
  { value: 'lofi', label: 'Lo-fi beats' },
  { value: 'piano', label: 'Soft piano' },
  { value: 'rain', label: 'Rain' },
  { value: 'forest', label: 'Forest' },
  { value: 'ocean', label: 'Ocean' },
  { value: 'fireplace', label: 'Fireplace' },
  { value: 'white-noise', label: 'White noise' },
  { value: 'brown-noise', label: 'Brown noise' },
  { value: 'instrumental', label: 'Instrumental' },
];

const STEPS = ['Your name', 'Where you are studying', 'Subjects', 'Study rhythm', 'Sound', 'Comfort', 'Reminders'];

export function OnboardingPage() {
  const { user, setUser } = useAuth();
  const { update: updateAppearance } = useAppearance();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subjectDraft, setSubjectDraft] = useState('');

  const [displayName, setDisplayName] = useState(user?.name ?? '');
  const [educationLevel, setEducationLevel] = useState<EducationLevel | null>(user?.educationLevel ?? null);
  const [subjects, setSubjects] = useState<string[]>(user?.subjects ?? []);
  const [studyMinutes, setStudyMinutes] = useState(user?.preferences.preferredStudyMinutes ?? 25);
  const [breakMinutes, setBreakMinutes] = useState(user?.preferences.preferredBreakMinutes ?? 5);
  const [dailyGoal, setDailyGoal] = useState<number | null>(user?.preferences.dailyStudyGoalMinutes ?? null);
  const [audioCategory, setAudioCategory] = useState(user?.preferences.preferredAudioCategory ?? 'lofi');
  const [theme, setTheme] = useState<ThemeMode>(user?.preferences.theme ?? 'system');
  const [textSize, setTextSize] = useState<TextSize>(user?.preferences.textSize ?? 'md');
  const [language, setLanguage] = useState<Language>(user?.preferences.language ?? 'en');
  const [notifyStudy, setNotifyStudy] = useState(user?.preferences.notifyStudyReminders ?? false);
  const [notifyQuote, setNotifyQuote] = useState(user?.preferences.notifyDailyQuote ?? true);
  const [notifyMood, setNotifyMood] = useState(user?.preferences.notifyMoodReminder ?? false);

  const addSubject = (value: string) => {
    const subject = value.trim();
    if (!subject || subjects.includes(subject) || subjects.length >= 12) return;
    setSubjects((current) => [...current, subject]);
    setSubjectDraft('');
  };

  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      const { user: updated } = await api.auth.onboarding({
        displayName: displayName.trim() || undefined,
        educationLevel: educationLevel ?? undefined,
        subjects,
        preferredStudyMinutes: studyMinutes,
        preferredBreakMinutes: breakMinutes,
        preferredAudioCategory: audioCategory,
        theme,
        textSize,
        language,
        dailyStudyGoalMinutes: dailyGoal,
        notifyStudyReminders: notifyStudy,
        notifyDailyQuote: notifyQuote,
        notifyMoodReminder: notifyMood,
      });
      setUser(updated);
      await updateAppearance({ theme, textSize, language }, { sync: false });
      toast.success('All set. Your study space is ready.');
      navigate('/dashboard', { replace: true });
    } catch (saveError) {
      setError(
        saveError instanceof ApiError
          ? saveError.message
          : 'We could not save your preferences. You can try again from Settings.',
      );
    } finally {
      setSaving(false);
    }
  };

  const isLast = step === STEPS.length - 1;
  const progress = ((step + 1) / STEPS.length) * 100;

  return (
    <div className="min-h-dvh">
      <div className="mm-container flex min-h-dvh max-w-3xl flex-col py-6">
        <header className="flex items-center justify-between gap-4">
          <Logo />
          <Button variant="ghost" size="sm" onClick={() => navigate('/dashboard', { replace: true })}>
            Skip everything
          </Button>
        </header>

        <main className="flex flex-1 items-center py-8">
          <Card padding="lg" className="w-full">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm text-muted">
                <span>
                  Step {step + 1} of {STEPS.length} — {STEPS[step]}
                </span>
                <span className="text-subtle">Everything here is optional</span>
              </div>
              <ProgressBar value={progress} label="Onboarding progress" />
            </div>

            <div className="mt-7 space-y-5">
              {error ? (
                <Alert tone="danger" title="Could not save just now" role="alert">
                  {error}
                </Alert>
              ) : null}

              {step === 0 ? (
                <>
                  <h1 className="font-display text-2xl font-semibold">What should we call you?</h1>
                  <p className="text-sm text-muted">
                    This is only used to greet you. You can change it whenever you like.
                  </p>
                  <Field label="Display name">
                    {({ id }) => (
                      <TextInput
                        id={id}
                        autoFocus
                        value={displayName}
                        placeholder="Your name or nickname"
                        onChange={(event) => setDisplayName(event.target.value)}
                      />
                    )}
                  </Field>
                </>
              ) : null}

              {step === 1 ? (
                <>
                  <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
                    <GraduationCap aria-hidden className="size-5 text-primary" />
                    Where are you studying right now?
                  </h1>
                  <p className="text-sm text-muted">
                    This changes how detailed the AI assistant's explanations are. Nothing is locked in.
                  </p>
                  <SegmentedControl
                    label="Education level"
                    value={educationLevel ?? 'other'}
                    onChange={(value) => setEducationLevel(value as EducationLevel)}
                    options={[
                      { value: 'high_school', label: 'High school' },
                      { value: 'university', label: 'University' },
                      { value: 'other', label: 'Something else' },
                    ]}
                  />
                </>
              ) : null}

              {step === 2 ? (
                <>
                  <h1 className="font-display text-2xl font-semibold">What are you working on?</h1>
                  <p className="text-sm text-muted">Add up to 12 subjects or topics. They help label your tasks.</p>
                  <div className="flex flex-wrap gap-2">
                    {subjects.map((subject) => (
                      <span
                        key={subject}
                        className="inline-flex items-center gap-1.5 rounded-full border border-primary-soft/50 bg-primary-quiet px-3 py-1 text-sm"
                      >
                        {subject}
                        <button
                          type="button"
                          aria-label={`Remove ${subject}`}
                          className="rounded-full p-0.5 text-subtle hover:text-ink"
                          onClick={() => setSubjects((current) => current.filter((entry) => entry !== subject))}
                        >
                          <X aria-hidden className="size-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <Field label="Add a subject" hint="Press Enter or Add to include it.">
                    {({ id }) => (
                      <div className="flex gap-2">
                        <TextInput
                          id={id}
                          value={subjectDraft}
                          placeholder="e.g. Organic chemistry"
                          onChange={(event) => setSubjectDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              addSubject(subjectDraft);
                            }
                          }}
                        />
                        <Button type="button" variant="outline" onClick={() => addSubject(subjectDraft)}>
                          Add
                        </Button>
                      </div>
                    )}
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    {SUBJECT_SUGGESTIONS.filter((entry) => !subjects.includes(entry))
                      .slice(0, 7)
                      .map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          className="rounded-full border border-line-strong bg-surface px-3 py-1 text-sm text-muted transition-colors hover:border-primary-soft hover:text-ink"
                          onClick={() => addSubject(suggestion)}
                        >
                          + {suggestion}
                        </button>
                      ))}
                  </div>
                </>
              ) : null}

              {step === 3 ? (
                <>
                  <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
                    <Timer aria-hidden className="size-5 text-primary" />
                    How long do you like to work?
                  </h1>
                  <p className="text-sm text-muted">
                    These become your timer defaults. Longer is not better — a sustainable rhythm is what counts.
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Focus block (minutes)">
                      {({ id }) => (
                        <TextInput
                          id={id}
                          type="number"
                          min={5}
                          max={180}
                          value={studyMinutes}
                          onChange={(event) => setStudyMinutes(Number(event.target.value))}
                        />
                      )}
                    </Field>
                    <Field label="Break (minutes)">
                      {({ id }) => (
                        <TextInput
                          id={id}
                          type="number"
                          min={1}
                          max={60}
                          value={breakMinutes}
                          onChange={(event) => setBreakMinutes(Number(event.target.value))}
                        />
                      )}
                    </Field>
                  </div>
                  <Field
                    label="Daily study goal (minutes, optional)"
                    hint="Leave empty if you would rather not set a target. Progress never punishes you for a quiet day."
                  >
                    {({ id }) => (
                      <TextInput
                        id={id}
                        type="number"
                        min={0}
                        max={600}
                        value={dailyGoal ?? ''}
                        placeholder="No goal"
                        onChange={(event) =>
                          setDailyGoal(event.target.value === '' ? null : Number(event.target.value))
                        }
                      />
                    )}
                  </Field>
                </>
              ) : null}

              {step === 4 ? (
                <>
                  <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
                    <Waves aria-hidden className="size-5 text-primary" />
                    What helps you concentrate?
                  </h1>
                  <p className="text-sm text-muted">
                    This becomes the default in Study With Music. You can always switch, or choose silence.
                  </p>
                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-medium">Preferred sound</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {AUDIO_CATEGORIES.map((category) => (
                        <label
                          key={category.value}
                          className={`flex cursor-pointer items-center gap-3 rounded-control border px-3.5 py-2.5 text-sm transition-colors ${
                            audioCategory === category.value
                              ? 'border-primary-soft bg-primary-quiet'
                              : 'border-line-strong hover:border-primary-soft'
                          }`}
                        >
                          <input
                            type="radio"
                            name="audio-category"
                            className="size-4 accent-[var(--primary)]"
                            checked={audioCategory === category.value}
                            onChange={() => setAudioCategory(category.value)}
                          />
                          {category.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </>
              ) : null}

              {step === 5 ? (
                <>
                  <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
                    <Palette aria-hidden className="size-5 text-primary" />
                    Make it comfortable to read
                  </h1>
                  <p className="text-sm text-muted">
                    Eye comfort matters. These settings apply immediately and are saved to your account.
                  </p>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Appearance</p>
                      <SegmentedControl
                        label="Theme"
                        value={theme}
                        onChange={setTheme}
                        options={[
                          { value: 'system', label: 'Follow system' },
                          { value: 'light', label: 'Light' },
                          { value: 'warm', label: 'Warm, low glare' },
                          { value: 'dark', label: 'Dark' },
                        ]}
                      />
                    </div>
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Text size</p>
                      <SegmentedControl
                        label="Text size"
                        value={textSize}
                        onChange={setTextSize}
                        options={[
                          { value: 'sm', label: 'Small' },
                          { value: 'md', label: 'Default' },
                          { value: 'lg', label: 'Large' },
                          { value: 'xl', label: 'Extra large' },
                        ]}
                      />
                    </div>
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Language</p>
                      <SegmentedControl
                        label="Language"
                        value={language}
                        onChange={setLanguage}
                        options={[
                          { value: 'en', label: 'English' },
                          { value: 'fr', label: 'Français' },
                          { value: 'ar', label: 'العربية' },
                        ]}
                      />
                      {language === 'ar' ? (
                        <p className="text-xs text-subtle">
                          Arabic switches the layout to right-to-left. Some longer passages are still in English.
                        </p>
                      ) : null}
                    </div>
                  </div>
                </>
              ) : null}

              {step === 6 ? (
                <>
                  <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
                    <Bell aria-hidden className="size-5 text-primary" />
                    Would reminders help?
                  </h1>
                  <p className="text-sm text-muted">
                    All of these are off the critical path. Nothing will guilt you for a missed day.
                  </p>
                  <div className="divide-y divide-[var(--border)]">
                    <Toggle
                      checked={notifyStudy}
                      onChange={setNotifyStudy}
                      label="Gentle study reminders"
                      description="At most one reminder a day, only on days you set a task."
                    />
                    <Toggle
                      checked={notifyQuote}
                      onChange={setNotifyQuote}
                      label="A daily quote on the dashboard"
                      description="Shown privately in the app. No emails."
                    />
                    <Toggle
                      checked={notifyMood}
                      onChange={setNotifyMood}
                      label="Optional mood check-in prompt"
                      description="A quiet nudge, never a requirement."
                    />
                  </div>
                  <Alert tone="info" title="You can change all of this later">
                    Settings → Comfort, Sound, Notifications. Your choices are stored on your account, not just this
                    browser.
                  </Alert>
                </>
              ) : null}
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
              <Button
                variant="ghost"
                onClick={() => setStep((current) => Math.max(0, current - 1))}
                disabled={step === 0 || saving}
                icon={<ArrowLeft aria-hidden className="size-4" />}
              >
                Back
              </Button>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="quiet" onClick={() => setStep((current) => current + 1)} disabled={saving || isLast}>
                  Skip this step
                </Button>
                {isLast ? (
                  <Button loading={saving} onClick={() => void finish()} icon={<Check aria-hidden className="size-4" />}>
                    Finish setup
                  </Button>
                ) : (
                  <Button
                    onClick={() => setStep((current) => current + 1)}
                    disabled={saving}
                    icon={<ArrowRight aria-hidden className="size-4" />}
                  >
                    Continue
                  </Button>
                )}
              </div>
            </div>
          </Card>
        </main>
      </div>
    </div>
  );
}
