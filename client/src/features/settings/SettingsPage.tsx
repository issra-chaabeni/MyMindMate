import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Accessibility,
  Bell,
  Download,
  Globe,
  KeyRound,
  LogOut,
  Palette,
  ShieldCheck,
  Trash2,
  User,
  Volume2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '../../components/layout/AppShell';
import { Alert, ProgressBar } from '../../components/ui/feedback';
import { Badge, Card, CardHeader } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { RangeSlider, SegmentedControl, Toggle } from '../../components/ui/controls';
import { Field, PasswordInput, TextInput } from '../../components/ui/field';
import { ConfirmDialog } from '../../components/ui/overlay';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../lib/utils';
import { useAppearance } from '../../providers/AppearanceProvider';
import { useAuth } from '../../providers/AuthProvider';
import { useTranslation } from '../../i18n';
import type { EducationLevel, Language, LineSpacing, TextSize, ThemeMode } from '../../types/api';

const SECTIONS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'comfort', label: 'Comfort & eyes', icon: Palette },
  { id: 'accessibility', label: 'Accessibility', icon: Accessibility },
  { id: 'sound', label: 'Sound defaults', icon: Volume2 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security', icon: KeyRound },
  { id: 'privacy', label: 'Privacy & data', icon: ShieldCheck },
] as const;

export function SettingsPage() {
  const { user, setUser, signOut } = useAuth();
  const { t } = useTranslation();
  const appearance = useAppearance();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [section, setSection] = useState<(typeof SECTIONS)[number]['id']>('profile');
  const [name, setName] = useState(user?.name ?? '');
  const [educationLevel, setEducationLevel] = useState<EducationLevel | null>(user?.educationLevel ?? null);
  const [subjectDraft, setSubjectDraft] = useState('');
  const [subjects, setSubjects] = useState<string[]>(user?.subjects ?? []);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordStrength, setPasswordStrength] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletionConfirmation, setDeletionConfirmation] = useState('');

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setEducationLevel(user.educationLevel);
    setSubjects(user.subjects);
  }, [user]);

  useEffect(() => {
    const score = [
      newPassword.length >= 10,
      /[a-zA-Z]/.test(newPassword),
      /[0-9]/.test(newPassword),
      /[^a-zA-Z0-9]/.test(newPassword),
      newPassword.length >= 14,
    ].filter(Boolean).length;
    setPasswordStrength((score / 5) * 100);
  }, [newPassword]);

  const saveProfile = useMutation({
    mutationFn: () =>
      api.profile.update({
        name: name.trim(),
        educationLevel,
        subjects,
      }),
    onSuccess: ({ user: updated }) => {
      setUser(updated);
      setProfileError(null);
      toast.success('Profile updated.');
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => {
      const message = error instanceof ApiError ? error.message : 'That change could not be saved.';
      setProfileError(message);
      toast.error(message);
    },
  });

  const savePreference = useMutation({
    mutationFn: (patch: Record<string, unknown>) => api.profile.preferences(patch),
    onSuccess: ({ user: updated }) => {
      setUser(updated);
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: () => toast.error('That preference could not be saved. Your local setting is still applied.'),
  });

  const changePassword = useMutation({
    mutationFn: () => api.profile.changePassword({ currentPassword, newPassword, confirmPassword }),
    onSuccess: (result) => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordError(null);
      toast.success(result.message);
    },
    onError: (error) => {
      const message =
        error instanceof ApiError
          ? error.issues.length > 0
            ? error.issues[0]!.message
            : error.message
          : 'Your password could not be changed.';
      setPasswordError(message);
    },
  });

  const deleteAccount = useMutation({
    mutationFn: () => api.profile.deleteAccount(deletionConfirmation),
    onSuccess: async () => {
      toast.success('Your account and all associated data have been deleted.');
      queryClient.clear();
      await signOut().catch(() => undefined);
      navigate('/', { replace: true });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'The account could not be deleted.'),
  });

  if (!user) return null;
  const preferences = user.preferences;

  const updateAppearance = async (
    patch: Partial<{ theme: ThemeMode; textSize: TextSize; lineSpacing: LineSpacing; reducedMotion: boolean; highContrast: boolean; comfortableReadingWidth: boolean; language: Language }>,
  ) => {
    await appearance.update(patch);
    void savePreference.mutate(patch as Record<string, unknown>);
  };

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="Settings"
        description="Comfort, sound, accessibility and your data. Everything here is applied immediately and saved to your account."
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="lg:sticky lg:top-24 lg:self-start">
          <ul className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
            {SECTIONS.map((entry) => {
              const Icon = entry.icon;
              return (
                <li key={entry.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setSection(entry.id)}
                    aria-current={section === entry.id ? 'true' : undefined}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-control px-3.5 py-2.5 text-sm transition-colors whitespace-nowrap',
                      section === entry.id ? 'bg-primary-quiet font-medium text-ink' : 'text-muted hover:bg-surface-2 hover:text-ink',
                    )}
                  >
                    <Icon aria-hidden className="size-4 shrink-0" />
                    {entry.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="space-y-5">
          {/* ------------------------------------------------------------ Profile */}
          {section === 'profile' ? (
            <Card>
              <CardHeader
                icon={<User className="size-5" />}
                title="Your profile"
                description="Only used to personalise the app. Nothing here is shared."
              />
              <div className="mt-5 space-y-4">
                {profileError ? (
                  <Alert tone="danger" role="alert">
                    {profileError}
                  </Alert>
                ) : null}

                <Field label="Display name" required>
                  {({ id }) => (
                    <TextInput id={id} value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
                  )}
                </Field>

                <div className="space-y-2">
                  <p className="text-sm font-medium text-ink">Education level</p>
                  <SegmentedControl
                    label="Education level"
                    value={educationLevel ?? 'other'}
                    onChange={(value) => setEducationLevel(value as EducationLevel)}
                    options={[
                      { value: 'high_school', label: 'High school' },
                      { value: 'university', label: 'University' },
                      { value: 'other', label: 'Other' },
                    ]}
                  />
                  <p className="text-sm text-subtle">
                    This changes how detailed the assistant's explanations are. You can change it any time.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-medium text-ink">Subjects</p>
                  <div className="flex flex-wrap gap-1.5">
                    {subjects.length === 0 ? <p className="text-sm text-subtle">No subjects added yet.</p> : null}
                    {subjects.map((subject) => (
                      <span
                        key={subject}
                        className="inline-flex items-center gap-1.5 rounded-full border border-primary-soft/50 bg-primary-quiet px-3 py-1 text-sm"
                      >
                        {subject}
                        <button
                          type="button"
                          aria-label={`Remove ${subject}`}
                          className="text-subtle hover:text-ink"
                          onClick={() => setSubjects((current) => current.filter((entry) => entry !== subject))}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <label className="sr-only" htmlFor="new-subject">
                      Add a subject
                    </label>
                    <TextInput
                      id="new-subject"
                      value={subjectDraft}
                      placeholder="Add a subject"
                      onChange={(event) => setSubjectDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        event.preventDefault();
                        const value = subjectDraft.trim();
                        if (value && !subjects.includes(value) && subjects.length < 12) {
                          setSubjects((current) => [...current, value]);
                          setSubjectDraft('');
                        }
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                  <Button loading={saveProfile.isPending} onClick={() => saveProfile.mutate()}>
                    Save profile
                  </Button>
                  <span className="text-xs text-subtle">
                    Email address: <strong className="font-medium text-muted">{user.email}</strong>
                    {user.emailVerified ? ' · verified' : ' · not verified'}
                  </span>
                </div>
              </div>
            </Card>
          ) : null}

          {/* ------------------------------------------------------------ Comfort */}
          {section === 'comfort' ? (
            <Card>
              <CardHeader
                icon={<Palette className="size-5" />}
                title="Comfort & eyes"
                description="Warm, low-glare themes and a text size that suits long reading sessions. Changes apply instantly."
              />
              <div className="mt-5 space-y-6">
                <div className="space-y-2">
                  <p className="text-sm font-medium text-ink">Theme</p>
                  <SegmentedControl
                    label="Theme"
                    value={appearance.theme}
                    onChange={(value) => void updateAppearance({ theme: value })}
                    options={[
                      { value: 'light', label: 'Light' },
                      { value: 'warm', label: 'Warm, low glare' },
                      { value: 'dark', label: 'Dark' },
                      { value: 'system', label: 'Follow system' },
                    ]}
                  />
                  <p className="text-sm text-subtle">
                    The warm theme reduces blue light; the dark theme uses deep green-grey rather than pure black.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-medium text-ink">Text size</p>
                  <SegmentedControl
                    label="Text size"
                    value={appearance.textSize}
                    onChange={(value) => void updateAppearance({ textSize: value })}
                    options={[
                      { value: 'sm', label: 'Small' },
                      { value: 'md', label: 'Default' },
                      { value: 'lg', label: 'Large' },
                      { value: 'xl', label: 'Extra large' },
                    ]}
                  />
                  <p className="text-sm text-subtle">
                    Scaling applies to everything, including form labels and the reading width of long answers.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-medium text-ink">Line spacing</p>
                  <SegmentedControl
                    label="Line spacing"
                    value={appearance.lineSpacing}
                    onChange={(value) => void updateAppearance({ lineSpacing: value })}
                    options={[
                      { value: 'normal', label: 'Normal' },
                      { value: 'relaxed', label: 'Relaxed' },
                      { value: 'loose', label: 'Loose' },
                    ]}
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-medium text-ink">Reading width</p>
                  <SegmentedControl
                    label="Reading width"
                    value={appearance.comfortableReadingWidth ? 'comfort' : 'wide'}
                    onChange={(value) => void updateAppearance({ comfortableReadingWidth: value === 'comfort' })}
                    options={[
                      { value: 'comfort', label: 'Comfortable measure' },
                      { value: 'wide', label: 'Use full width' },
                    ]}
                  />
                  <p className="text-sm text-subtle">
                    Long passages are easier to follow when a line does not stretch across the screen.
                  </p>
                </div>
              </div>
            </Card>
          ) : null}

          {/* ------------------------------------------------------ Accessibility */}
          {section === 'accessibility' ? (
            <Card>
              <CardHeader
                icon={<Accessibility className="size-5" />}
                title="Accessibility"
                description="MindMate aims at WCAG 2.2 AA. These controls change the interface for real, not cosmetically."
              />
              <div className="mt-5 divide-y divide-[var(--border)]">
                <Toggle
                  checked={appearance.reducedMotion}
                  onChange={(value) => void updateAppearance({ reducedMotion: value })}
                  label="Reduce motion"
                  description="Stops transitions and animations. Your operating system setting is always respected as well."
                />
                <Toggle
                  checked={appearance.highContrast}
                  onChange={(value) => void updateAppearance({ highContrast: value })}
                  label="Higher contrast"
                  description="Strengthens text and borders beyond the default pastel palette."
                />
                <Toggle
                  checked={appearance.comfortableReadingWidth}
                  onChange={(value) => void updateAppearance({ comfortableReadingWidth: value })}
                  label="Comfortable reading width"
                  description="Keeps long-form text at a readable measure."
                />
              </div>

              <div className="mt-5 space-y-2 border-t border-line pt-5">
                <p className="flex items-center gap-2 text-sm font-medium text-ink">
                  <Globe aria-hidden className="size-4 text-primary" />
                  {t('language.label')}
                </p>
                <SegmentedControl
                  label="Language"
                  value={appearance.language}
                  onChange={(value) => void updateAppearance({ language: value })}
                  options={[
                    { value: 'en', label: 'English' },
                    { value: 'fr', label: 'Français' },
                    { value: 'ar', label: 'العربية' },
                  ]}
                />
                {appearance.language === 'ar' ? (
                  <p className="text-sm text-subtle">
                    Arabic switches the whole layout to right-to-left using logical spacing, so nothing is mirrored
                    incorrectly. Some longer feature copy is still in English.
                  </p>
                ) : null}
              </div>

              <Alert tone="info" className="mt-5" title="Keyboard and screen readers">
                Every page is operable by keyboard, dialogs trap focus correctly, controls have accessible names, and
                status messages are announced. If anything is hard to use, that is a bug worth reporting.
              </Alert>
            </Card>
          ) : null}

          {/* ------------------------------------------------------------- Sound */}
          {section === 'sound' ? (
            <Card>
              <CardHeader
                icon={<Volume2 className="size-5" />}
                title="Sound defaults"
                description="What Study With Music should do when you open it."
              />
              <div className="mt-5 space-y-5">
                <RangeSlider
                  label="Default volume"
                  value={preferences.preferredVolume}
                  onChange={(value) => {
                    void savePreference.mutate({ preferredVolume: value });
                  }}
                  format={(value) => `${value}%`}
                />

                <Field label="Preferred category" hint="Used when you open the music page with no track selected.">
                  {({ id }) => (
                    <select
                      id={id}
                      value={preferences.preferredAudioCategory ?? ''}
                      onChange={(event) => void savePreference.mutate({ preferredAudioCategory: event.target.value || null })}
                      className="w-full rounded-control border border-line-strong bg-surface px-3.5 py-2.5 text-sm"
                    >
                      <option value="">No preference</option>
                      {['lofi', 'piano', 'rain', 'forest', 'ocean', 'fireplace', 'white-noise', 'brown-noise', 'instrumental'].map(
                        (category) => (
                          <option key={category} value={category}>
                            {category.replace(/-/g, ' ')}
                          </option>
                        ),
                      )}
                    </select>
                  )}
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Focus length (minutes)">
                    {({ id }) => (
                      <TextInput
                        id={id}
                        type="number"
                        min={5}
                        max={180}
                        value={preferences.preferredStudyMinutes}
                        onChange={(event) =>
                          void savePreference.mutate({ preferredStudyMinutes: Number(event.target.value) })
                        }
                      />
                    )}
                  </Field>
                  <Field label="Break length (minutes)">
                    {({ id }) => (
                      <TextInput
                        id={id}
                        type="number"
                        min={1}
                        max={60}
                        value={preferences.preferredBreakMinutes}
                        onChange={(event) =>
                          void savePreference.mutate({ preferredBreakMinutes: Number(event.target.value) })
                        }
                      />
                    )}
                  </Field>
                </div>

                <div className="divide-y divide-[var(--border)]">
                  <Toggle
                    checked={preferences.audioFadeOut}
                    onChange={(value) => void savePreference.mutate({ audioFadeOut: value })}
                    label="Fade audio out when stopping"
                    description="A gentle fade instead of an abrupt cut."
                  />
                </div>

                <Alert tone="info" title="Where audio comes from">
                  Bundled soundscapes are generated tone and noise loops stored with the app and released as public
                  domain — they play with no internet connection. Remote tracks need a connection, and missing files are
                  labelled unavailable rather than faked.
                </Alert>
              </div>
            </Card>
          ) : null}

          {/* ----------------------------------------------------- Notifications */}
          {section === 'notifications' ? (
            <Card>
              <CardHeader
                icon={<Bell className="size-5" />}
                title="Notifications"
                description="Quiet by default. Nothing here is designed to make you feel behind."
              />
              <div className="mt-5 divide-y divide-[var(--border)]">
                <Toggle
                  checked={preferences.notifyStudyReminders}
                  onChange={(value) => void savePreference.mutate({ notifyStudyReminders: value })}
                  label="Gentle study reminders"
                  description="At most one a day, and only when you have actually planned something."
                />
                <Toggle
                  checked={preferences.notifyDailyQuote}
                  onChange={(value) => void savePreference.mutate({ notifyDailyQuote: value })}
                  label="Daily quote on the dashboard"
                  description="Shown privately in the app. No emails are sent."
                />
                <Toggle
                  checked={preferences.notifyMoodReminder}
                  onChange={(value) => void savePreference.mutate({ notifyMoodReminder: value })}
                  label="Optional mood check-in prompt"
                  description="A quiet nudge. The check-in is never required."
                />
                <Toggle
                  checked={preferences.showProgressReminders}
                  onChange={(value) => void savePreference.mutate({ showProgressReminders: value })}
                  label="Gentle suggestions on the dashboard"
                  description="Turn this off to see only your own data and tasks."
                />
              </div>

              <div className="mt-5 border-t border-line pt-5">
                <Field
                  label="Daily study goal (minutes, optional)"
                  hint="Leave empty for no goal. A goal is a direction, and missing it is never shown as a failure."
                >
                  {({ id }) => (
                    <TextInput
                      id={id}
                      type="number"
                      min={0}
                      max={600}
                      value={preferences.dailyStudyGoalMinutes ?? ''}
                      placeholder="No goal"
                      onChange={(event) =>
                        void savePreference.mutate({
                          dailyStudyGoalMinutes: event.target.value === '' ? null : Number(event.target.value),
                        })
                      }
                    />
                  )}
                </Field>
              </div>

              <div className="mt-5 rounded-control border border-line bg-surface-2 px-4 py-3">
                <p className="text-sm text-muted">
                  MindMate never shows a broken-streak warning or a guilt-toned notification. If a reminder ever feels
                  like pressure, turn it off — that is the intended use.
                </p>
              </div>
            </Card>
          ) : null}

          {/* ---------------------------------------------------------- Security */}
          {section === 'security' ? (
            <>
              <Card>
                <CardHeader
                  icon={<KeyRound className="size-5" />}
                  title="Change your password"
                  description="Changing your password signs out every other device."
                />
                <div className="mt-5 space-y-4">
                  {passwordError ? (
                    <Alert tone="danger" role="alert">
                      {passwordError}
                    </Alert>
                  ) : null}

                  <Field label="Current password" required>
                    {({ id }) => (
                      <PasswordInput
                        id={id}
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(event) => setCurrentPassword(event.target.value)}
                      />
                    )}
                  </Field>

                  <Field label="New password" required>
                    {({ id }) => (
                      <PasswordInput
                        id={id}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(event) => setNewPassword(event.target.value)}
                      />
                    )}
                  </Field>

                  {newPassword ? (
                    <div className="space-y-1.5">
                      <ProgressBar
                        value={passwordStrength}
                        label="Password strength"
                        tone={passwordStrength > 60 ? 'success' : passwordStrength > 35 ? 'primary' : 'accent'}
                      />
                      <p className="text-xs text-subtle">
                        Longer is better than complicated. A passphrase of three or four words is excellent.
                      </p>
                    </div>
                  ) : null}

                  <Field label="Confirm new password" required>
                    {({ id }) => (
                      <PasswordInput
                        id={id}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                      />
                    )}
                  </Field>

                  <Button
                    loading={changePassword.isPending}
                    onClick={() => changePassword.mutate()}
                    disabled={!currentPassword || !newPassword || !confirmPassword}
                  >
                    Change password
                  </Button>
                </div>
              </Card>

              <Card>
                <CardHeader title="Sessions" description="You are signed in on this browser." level={3} />
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Badge tone="success">session active</Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<LogOut aria-hidden className="size-4" />}
                    onClick={async () => {
                      await signOut();
                      navigate('/', { replace: true });
                    }}
                  >
                    Sign out of this device
                  </Button>
                </div>
                <p className="mt-3 text-sm text-subtle">
                  Sessions are opaque tokens kept in an httpOnly cookie and stored only as a hash. You can revoke every
                  other session at once by changing your password.
                </p>
              </Card>
            </>
          ) : null}

          {/* ----------------------------------------------------------- Privacy */}
          {section === 'privacy' ? (
            <>
              <Card>
                <CardHeader
                  icon={<Download className="size-5" />}
                  title="Export your data"
                  description="A single JSON file containing your account, tasks, sessions, mood entries, conversations, saved material and favourites."
                />
                <div className="mt-5 space-y-3">
                  <a
                    className="inline-flex h-11 items-center gap-2 rounded-control border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-2"
                    href={api.profile.exportUrl()}
                    download
                  >
                    <Download aria-hidden className="size-4" />
                    Download my data
                  </a>
                  <p className="text-sm text-subtle">
                    The download is generated on the server for the signed-in account only. It may take a moment for
                    large accounts.
                  </p>
                </div>
              </Card>

              <Card>
                <CardHeader title="What we store" level={3} />
                <ul className="mt-4 space-y-2 text-sm text-muted">
                  <li>• Your name, email and an Argon2id hash of your password — never the password itself.</li>
                  <li>• Your tasks, sessions, mood entries, conversations, saved material and preferences.</li>
                  <li>• Interface preferences in this browser too, so the theme applies before the page paints.</li>
                  <li>• Nothing about you is shared with another account, and mood history is never sent to the AI provider.</li>
                </ul>
              </Card>

              <Card className="border-danger/30">
                <CardHeader
                  icon={<Trash2 className="size-5" />}
                  title="Delete your account"
                  description="Removes your account and every related record immediately and permanently. This cannot be undone, and there is no backup to restore from."
                />
                <div className="mt-5 space-y-4">
                  <Field label="Type DELETE to confirm" required>
                    {({ id }) => (
                      <TextInput
                        id={id}
                        value={deletionConfirmation}
                        placeholder="DELETE"
                        onChange={(event) => setDeletionConfirmation(event.target.value)}
                      />
                    )}
                  </Field>
                  <Button
                    variant="danger"
                    disabled={deletionConfirmation !== 'DELETE'}
                    onClick={() => setDeleteOpen(true)}
                    icon={<Trash2 aria-hidden className="size-4" />}
                  >
                    Delete my account permanently
                  </Button>
                </div>
              </Card>
            </>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete your account?"
        description="Every task, session, mood entry, conversation and saved item will be permanently removed."
        confirmLabel="Delete everything"
        onConfirm={async () => {
          await deleteAccount.mutateAsync();
        }}
      />
    </>
  );
}
