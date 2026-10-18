import { BookOpen, Compass, GraduationCap, HeartHandshake, Leaf, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Logo } from '../../components/common/Logo';
import { LinkButton } from '../../components/ui/button';
import { Card, CardHeader } from '../../components/ui/card';

const PRINCIPLES = [
  { icon: Leaf, title: 'Calm over pressure', body: 'Nothing in the interface rushes you. No timers counting down at you before you are ready.' },
  { icon: Compass, title: 'Progress over perfection', body: 'Progress is recorded, never scored. A quiet week is data, not a failure.' },
  { icon: GraduationCap, title: 'Personalisation over one-size-fits-all', body: 'Explanations match your level, and study defaults match the rhythm you actually keep.' },
  { icon: HeartHandshake, title: 'Encouragement instead of guilt', body: 'MindMate will not shame you for a missed session, a break, or a difficult day.' },
  { icon: Sparkles, title: 'Useful AI instead of unnecessary AI', body: 'The assistant is for understanding, planning and practice - not for generating work you never read.' },
  { icon: ShieldCheck, title: 'Privacy and accessibility by design', body: 'Private by default, keyboard-operable, readable in every theme, and yours to export or delete.' },
];

export function AboutPage() {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface/85 backdrop-blur">
        <div className="mm-container flex h-16 items-center justify-between gap-4">
          <Link to="/" className="rounded-control" aria-label="MindMate AI home">
            <Logo size={32} />
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1">
            <Link className="rounded-control px-3 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-ink" to="/">
              Home
            </Link>
            <LinkButton to="/sign-up" size="sm">
              Start your journey
            </LinkButton>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mm-container max-w-4xl py-14">
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm font-medium uppercase tracking-wide text-primary">
            <BookOpen aria-hidden className="size-4" />
            About MindMate AI
          </p>
          <h1 className="font-display text-4xl font-semibold text-ink">
            A study companion that makes the next step feel possible
          </h1>
          <p className="mm-prose text-lg text-muted">
            MindMate AI exists for students who feel overwhelmed by revision — not because they are not capable, but
            because the tools they are given treat studying like a competition to be won.
          </p>
        </div>

        <section className="mt-12 space-y-5">
          <h2 className="font-display text-2xl font-semibold text-ink">Why it exists</h2>
          <div className="mm-prose space-y-4 text-muted">
            <p>
              Revision advice usually assumes a student who is already comfortable: highlight the notes, make the
              schedule, sit for the hour. For someone who is tired, anxious or simply unsure where to begin, that advice
              adds another task rather than removing one.
            </p>
            <p>
              MindMate turns the same situation into a smaller question. What is one thing you could do in ten minutes?
              Would a quieter sound help? Would breaking this task in two make it startable? The app answers that
              question, and then gets out of the way.
            </p>
          </div>
        </section>

        <section className="mt-12 space-y-5">
          <h2 className="font-display text-2xl font-semibold text-ink">Who it is for</h2>
          <div className="grid gap-5 sm:grid-cols-3">
            {[
              {
                title: 'High school students',
                body: 'Preparing for exams where the syllabus feels larger than the time available.',
              },
              {
                title: 'University students',
                body: 'Balancing several modules, reading lists and deadlines at once.',
              },
              {
                title: 'Anyone rebuilding a routine',
                body: 'Returning to study after a difficult period or a long break, at a pace that fits.',
              },
            ].map((item) => (
              <Card key={item.title} tone="quiet">
                <h3 className="font-display text-base font-semibold text-ink">{item.title}</h3>
                <p className="mt-1.5 text-sm text-muted">{item.body}</p>
              </Card>
            ))}
          </div>
        </section>

        <section className="mt-12 space-y-5">
          <h2 className="font-display text-2xl font-semibold text-ink">What MindMate believes</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {PRINCIPLES.map((principle) => {
              const Icon = principle.icon;
              return (
                <Card key={principle.title}>
                  <CardHeader
                    icon={<Icon className="size-5" />}
                    title={principle.title}
                    description={principle.body}
                    level={3}
                  />
                </Card>
              );
            })}
          </div>
        </section>

        <section className="mt-12 space-y-5">
          <h2 className="font-display text-2xl font-semibold text-ink">Our commitment to supportive learning</h2>
          <div className="mm-prose space-y-4 text-muted">
            <p>
              The assistant is built to help you think, not to think for you. It explains a concept in smaller steps,
              builds practice questions from your own notes, and works through a mistake with you — starting with what
              you got right. It will tell you when it is unsure, and it will not invent a source it has not read.
            </p>
            <p>
              MindMate is not a teacher, a doctor or a therapist. Wellbeing suggestions in the mood check-in are general
              and non-clinical, and the app cannot and will not assess how you feel. If something is genuinely
              difficult, the right next step is a person — a teacher, a tutor, a doctor or someone you trust.
            </p>
          </div>
        </section>

        <section id="privacy" className="mt-12 space-y-5">
          <h2 className="font-display text-2xl font-semibold text-ink">Privacy notice in plain language</h2>
          <Card tone="quiet">
            <ul className="space-y-3 text-sm text-muted">
              {[
                'Your mood notes, AI conversations, tasks, sessions and saved material are visible only to your account. Every server query is filtered by the signed-in user.',
                'Your password is hashed with Argon2id. It is never stored, logged or emailed in a readable form.',
                'Sessions are opaque random tokens kept in an httpOnly cookie and stored only as a hash in the database. Nothing authentication-related is kept in browser storage.',
                'Uploaded study documents are read in memory. The file itself is not saved; only the extracted text is sent to the AI service when you choose to send it.',
                'Interface preferences (theme, text size, language, volume) are stored in your browser and on your account so they follow you between devices.',
                'You can export everything as JSON, delete individual mood entries, clear your mood history, or delete the account and all associated data permanently.',
                'Mood history is never sent to the AI provider, and the assistant is not given your account history — only the recent turns of the conversation you are in.',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                  {item}
                </li>
              ))}
            </ul>
          </Card>
        </section>

        <section className="mt-12 space-y-5">
          <h2 className="font-display text-2xl font-semibold text-ink">Being honest about limitations</h2>
          <div className="mm-prose space-y-4 text-muted">
            <p>
              MindMate AI is an independent project. Some features depend on services the person running it must
              configure: the AI assistant needs a provider API key, and password reset emails need SMTP credentials.
              Where those are missing, the application says so directly — the AI falls back to clearly-labelled local
              study helpers rather than pretending a model answered.
            </p>
            <p>
              The bundled soundscapes are generated tones and noise loops released as public domain, so they can be
              redistributed freely. Tracks whose files have not been added are shown as unavailable, never as silent
              controls that appear to work.
            </p>
            <p>
              Statistics are computed only from records you create. There are no sample testimonials, no invented user
              numbers, and no claims about how much the AI will improve your grades.
            </p>
          </div>
        </section>

        <div className="mt-14 flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-surface p-6">
          <div className="space-y-1">
            <p className="font-display text-lg font-semibold text-ink">Your pace. Your space. Your progress.</p>
            <p className="text-sm text-muted">Set up your study space in about two minutes.</p>
          </div>
          <LinkButton to="/sign-up">Start your journey</LinkButton>
        </div>
      </main>
    </div>
  );
}
