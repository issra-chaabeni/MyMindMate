import {
  ArrowRight,
  BookOpen,
  Check,
  Contrast,
  Heart,
  HeartPulse,
  Leaf,
  ListTodo,
  Lock,
  MoonStar,
  Music,
  Quote,
  ShieldCheck,
  Sparkles,
  Timer,
  Type,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Logo } from '../../components/common/Logo';
import { Badge, Card, CardHeader } from '../../components/ui/card';
import { SegmentedControl } from '../../components/ui/controls';
import { LinkButton } from '../../components/ui/button';

const FEATURES = [
  {
    icon: Sparkles,
    title: 'An AI study assistant that explains',
    body:
      'Eight study modes: explain a concept, summarise a lesson, build flashcards, quiz you, plan revision, or talk through a mistake without being made to feel bad about it. Answers adapt to your level, and every mode works on your own notes.',
    points: ['Paste notes or upload a PDF / TXT', 'Flashcards and quizzes you can save and reopen', 'Says when it is unsure'],
  },
  {
    icon: Music,
    title: 'Study With Music',
    body:
      'Real, playable soundscapes: lo-fi, soft piano, rain, forest, ocean, fireplace, white and brown noise, and slow instrumental. Five focus presets configure the player in one click, and a compact player keeps playing as you move between pages.',
    points: ['Seek, volume, repeat, shuffle, favourites', 'Fade-out when you stop', 'Silence is always one option'],
  },
  {
    icon: HeartPulse,
    title: 'A gentle mood check-in',
    body:
      'Optional, private and non-judgemental. Choose how you are arriving, and get a suggestion that fits: a ten-minute step, a real break, quieter sound, or help splitting a task into smaller pieces.',
    points: ['No scores and no streaks to break', 'Private history you can delete', 'Never a diagnosis, never medical advice'],
  },
  {
    icon: Contrast,
    title: 'Built for comfortable reading',
    body:
      'Warm cream light theme, a muted dark theme, and a low-glare warm theme. Adjust text size, line spacing, reading width, contrast and animation. Your choices follow you between devices.',
    points: ['Light, dark, warm and system themes', 'Text size and spacing controls', 'Reduced-motion and high-contrast support'],
  },
];

const STEPS = [
  {
    number: '01',
    title: 'Tell us a little',
    body: 'A two-minute setup: your level, subjects, preferred session length and the sound that helps you concentrate.',
    icon: Leaf,
  },
  {
    number: '02',
    title: 'Plan one real step',
    body: 'Add a task with an estimate and a date. If it feels too big, ask the assistant to break it into smaller pieces.',
    icon: ListTodo,
  },
  {
    number: '03',
    title: 'Study at your pace',
    body: 'Run a focus timer with your soundscape behind it. When the timer ends, you decide whether the task is done.',
    icon: Timer,
  },
];

export function LandingPage() {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur">
        <div className="mm-container flex h-16 items-center justify-between gap-4">
          <Link to="/" className="rounded-control" aria-label="MindMate AI home">
            <Logo size={32} />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            <a className="rounded-control px-3 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-ink" href="#features">
              Features
            </a>
            <a className="rounded-control px-3 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-ink" href="#how">
              How it works
            </a>
            <a className="rounded-control px-3 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-ink" href="#privacy">
              Privacy
            </a>
            <Link className="rounded-control px-3 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-ink" to="/about">
              About
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            <LinkButton to="/sign-in" variant="ghost" size="sm">
              Sign in
            </LinkButton>
            <LinkButton to="/sign-up" size="sm">
              Start your journey
            </LinkButton>
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* ---------------------------------------------------------------- Hero */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -end-24 -top-24 size-[28rem] rounded-full bg-primary-quiet blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -start-32 top-40 size-[22rem] rounded-full bg-accent-quiet blur-3xl"
          />

          <div className="mm-container relative grid items-center gap-12 py-14 lg:grid-cols-2 lg:py-20">
            <div className="space-y-6">
              <Badge tone="primary" icon={<MoonStar className="size-3.5" />}>
                A quiet study room, not a productivity dashboard
              </Badge>

              <h1 className="font-display text-4xl font-semibold leading-tight text-ink sm:text-5xl">
                Your pace. Your space. <span className="text-primary">Your progress.</span>
              </h1>

              <p className="mm-prose text-lg text-muted">
                MindMate AI is a calm study companion for high school and university students. An AI assistant that
                explains ideas in your own terms, soundscapes that actually play, honest timers, and interface settings
                that are kind to your eyes.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <LinkButton to="/sign-up" size="lg" icon={<ArrowRight aria-hidden className="size-4" />}>
                  Start your journey
                </LinkButton>
                <a
                  href="#features"
                  className="inline-flex h-12 items-center gap-2 rounded-control border border-line-strong bg-surface px-6 text-base font-medium text-ink transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Explore features
                </a>
              </div>

              <ul className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm text-muted">
                {['No streaks to break', 'No invented statistics', 'Private mood notes'].map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <Check aria-hidden className="size-4 text-primary" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* A real composition of the interface, built from the app's own components
                and design tokens - not a screenshot or a mocked-up image. */}
            <AppPreview />
          </div>
        </section>

        {/* ------------------------------------------------------------ Features */}
        <section id="features" className="border-t border-line bg-surface/60 py-16">
          <div className="mm-container space-y-10">
            <div className="max-w-2xl space-y-3">
              <h2 className="font-display text-3xl font-semibold text-ink">What is actually inside</h2>
              <p className="text-muted">
                Every feature below is implemented in this application. Where something needs configuration — an AI
                provider, an email account — the app says so plainly instead of pretending.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <Card key={feature.title} tone="default" className="flex flex-col">
                    <CardHeader icon={<Icon className="size-5" />} title={feature.title} description={feature.body} />
                    <ul className="mt-4 space-y-1.5 border-t border-line pt-4">
                      {feature.points.map((point) => (
                        <li key={point} className="flex items-start gap-2 text-sm text-muted">
                          <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                          {point}
                        </li>
                      ))}
                    </ul>
                  </Card>
                );
              })}
            </div>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
              <Card tone="quiet">
                <CardHeader
                  icon={<Quote className="size-5" />}
                  title="Encouragement without pressure"
                  description="A library of short, original quotes. Refresh for another, save the ones that help, and never see the same line twice in a row."
                />
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {[
                    'Small steps still move you forward.',
                    'You do not have to do everything today.',
                    'Progress can be quiet.',
                    'Rest is part of a sustainable rhythm.',
                  ].map((quote) => (
                    <p key={quote} className="rounded-control border border-line bg-surface px-4 py-3 text-sm italic text-muted">
                      “{quote}”
                    </p>
                  ))}
                </div>
              </Card>

              <Card tone="primary">
                <CardHeader
                  icon={<Heart className="size-5" />}
                  title="How would you like to study today?"
                  description="Pick a mood for the session and the app adjusts its suggestion, not your worth."
                />
                <ul className="mt-4 space-y-2 text-sm">
                  {[
                    'I want to focus',
                    'I need help understanding something',
                    'I want to revise',
                    'I need a gentle start',
                    'I want a short break',
                  ].map((option) => (
                    <li key={option} className="rounded-control border border-line bg-surface px-3.5 py-2.5 text-ink">
                      {option}
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>
        </section>

        {/* --------------------------------------------------------- How it works */}
        <section id="how" className="py-16">
          <div className="mm-container space-y-10">
            <div className="max-w-2xl space-y-3">
              <h2 className="font-display text-3xl font-semibold text-ink">How it works</h2>
              <p className="text-muted">
                Three steps. No gamified pressure, no streak you can lose, no leaderboard to fall behind on.
              </p>
            </div>

            <ol className="grid gap-5 md:grid-cols-3">
              {STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <li key={step.number}>
                    <Card className="h-full">
                      <div className="flex items-center justify-between">
                        <span aria-hidden="true" className="rounded-xl bg-primary-quiet p-2 text-primary">
                          <Icon className="size-5" />
                        </span>
                        <span className="font-display text-2xl font-semibold text-subtle/60">{step.number}</span>
                      </div>
                      <h3 className="mt-4 font-display text-lg font-semibold text-ink">{step.title}</h3>
                      <p className="mt-2 text-sm text-muted">{step.body}</p>
                    </Card>
                  </li>
                );
              })}
            </ol>

            <Card tone="accent" className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-display text-lg font-semibold text-ink">Ready when you are</p>
                <p className="text-sm text-muted">
                  Create an account, or look around the About page first. There is no timer on this decision.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <LinkButton to="/sign-up" icon={<ArrowRight aria-hidden className="size-4" />}>
                  Start your journey
                </LinkButton>
                <LinkButton to="/about" variant="outline">
                  Read about MindMate
                </LinkButton>
              </div>
            </Card>
          </div>
        </section>

        {/* ------------------------------------------------------------- Privacy */}
        <section id="privacy" className="border-t border-line bg-surface/60 py-16">
          <div className="mm-container grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
            <div className="space-y-4">
              <h2 className="flex items-center gap-2 font-display text-3xl font-semibold text-ink">
                <ShieldCheck aria-hidden className="size-6 text-primary" />
                Privacy, by design
              </h2>
              <div className="mm-prose space-y-3 text-muted">
                <p>
                  Mood notes, conversations, tasks and saved material belong to one account and are never visible to
                  another student. Every private record is filtered by the signed-in user on the server — a user id sent
                  from the browser is never trusted as proof of ownership.
                </p>
                <p>
                  Passwords are hashed with Argon2id. Sessions are opaque tokens stored hashed in a httpOnly cookie, so a
                  database leak cannot hand someone a working login. Studies you upload are read in memory and only the
                  extracted text is passed to the AI service when you send it.
                </p>
                <p>
                  Everything remains yours: export your full account as JSON at any time, or delete the account and every
                  related record permanently.
                </p>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {[
                  { icon: Lock, text: 'httpOnly session cookies, never localStorage tokens' },
                  { icon: Type, text: 'Accessibility controls that really change the interface' },
                  { icon: BookOpen, text: 'No fabricated testimonials or invented statistics' },
                  { icon: Leaf, text: 'AI used for study help, not for doing the learning for you' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.text} className="flex items-start gap-2.5 text-sm text-muted">
                      <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                      {item.text}
                    </li>
                  );
                })}
              </ul>
            </div>

            <Card tone="quiet" className="h-fit">
              <CardHeader title="What MindMate will not do" level={3} />
              <ul className="mt-4 space-y-2.5 text-sm text-muted">
                {[
                  'Diagnose a mental health condition from a mood entry',
                  'Present wellbeing suggestions as medical advice',
                  'Claim a study session or a task was completed for you',
                  'Show a broken streak as a failure',
                  'Pretend an AI model is connected when it is not',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                    {item}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-10">
        <div className="mm-container grid gap-8 md:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="space-y-3">
            <Logo />
            <p className="max-w-sm text-sm text-subtle">
              MindMate AI supports your learning. It does not replace your teachers, and it is not a medical service.
            </p>
          </div>
          <nav aria-label="Product" className="space-y-2 text-sm">
            <p className="font-medium text-ink">Product</p>
            <a className="block text-muted hover:text-ink" href="#features">Features</a>
            <a className="block text-muted hover:text-ink" href="#how">How it works</a>
            <Link className="block text-muted hover:text-ink" to="/about">About</Link>
            <Link className="block text-muted hover:text-ink" to="/sign-up">Create an account</Link>
          </nav>
          <nav aria-label="Account" className="space-y-2 text-sm">
            <p className="font-medium text-ink">Account</p>
            <Link className="block text-muted hover:text-ink" to="/sign-in">Sign in</Link>
            <Link className="block text-muted hover:text-ink" to="/forgot-password">Reset a password</Link>
            <Link className="block text-muted hover:text-ink" to="/about#privacy">Privacy notice</Link>
          </nav>
        </div>
        <div className="mm-container mt-8 border-t border-line pt-6 text-xs text-subtle">
          MindMate AI · Your pace. Your space. Your progress.
        </div>
      </footer>
    </div>
  );
}

/**
 * A live composition of the app's own interface language. Built from the real
 * design tokens so the preview cannot drift away from the product.
 */
function AppPreview() {
  return (
    <div className="relative">
      <div aria-hidden="true" className="absolute -inset-4 rounded-[2rem] bg-accent-quiet/60 blur-2xl" />
      <div className="relative space-y-4 rounded-[1.6rem] border border-line bg-surface p-4 shadow-[var(--shadow-lifted)] sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl bg-primary-quiet text-primary">
              <MoonStar className="size-4.5" />
            </span>
            <div>
              <p className="text-sm font-medium text-ink">Good evening, Sam</p>
              <p className="text-xs text-subtle">One small step is enough today.</p>
            </div>
          </div>
          <Badge tone="accent">preview</Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-card border border-line bg-surface-2 p-3.5">
            <p className="text-xs font-medium uppercase tracking-wide text-subtle">Today</p>
            <p className="mt-1 font-display text-xl font-semibold text-ink">18 min</p>
            <div className="mt-2 flex items-end gap-1" aria-hidden="true">
              {[4, 9, 6, 14, 18, 7, 0].map((value, index) => (
                <span
                  key={index}
                  className="w-full rounded-t bg-primary-soft"
                  style={{ height: `${6 + value * 2.6}px` }}
                />
              ))}
            </div>
            <p className="mt-2 text-xs text-subtle">Mon – Sun · from your real sessions</p>
          </div>

          <div className="rounded-card border border-line bg-surface-2 p-3.5">
            <p className="text-xs font-medium uppercase tracking-wide text-subtle">Next up</p>
            <p className="mt-1 text-sm text-ink">Cell respiration — active recall</p>
            <p className="mt-0.5 text-xs text-subtle">25 min · Biology</p>
            <div className="mt-3 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-medium text-on-primary">
                <Timer aria-hidden className="size-3.5" /> 25:00
              </span>
              <span className="text-xs text-subtle">or take a gentle 10</span>
            </div>
          </div>
        </div>

        <div className="rounded-card border border-line bg-surface-2 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm text-ink">Rain on a Window</p>
              <p className="text-xs text-subtle">rain · bundled, works offline</p>
            </div>
            <div className="flex items-center gap-1.5 text-subtle">
              <Music aria-hidden className="size-4" />
              <span className="text-xs">playing</span>
            </div>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden="true">
            <div className="h-full w-2/5 rounded-full bg-primary" />
          </div>
        </div>

        <div className="rounded-card border border-line bg-surface-2 p-3.5">
          <p className="text-xs font-medium uppercase tracking-wide text-subtle">How are you arriving?</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {['Happy', 'Calm', 'Focused', 'Okay', 'Tired', 'Stressed', 'Overwhelmed', 'Sad'].map((mood) => (
              <span
                key={mood}
                className={`rounded-full border px-2.5 py-1 text-xs ${
                  mood === 'Calm' ? 'border-primary-soft bg-primary-quiet text-ink' : 'border-line text-muted'
                }`}
              >
                {mood}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-dashed border-line-strong px-3.5 py-3">
          <p className="text-sm italic text-muted">“Small steps still move you forward.”</p>
          <span className="text-xs text-subtle">from the quote library</span>
        </div>

        <SegmentedControl
          label="Preview of comfort settings"
          size="sm"
          value="md"
          onChange={() => undefined}
          options={[
            { value: 'sm', label: 'A−' },
            { value: 'md', label: 'A' },
            { value: 'lg', label: 'A+' },
          ]}
        />
      </div>
    </div>
  );
}
