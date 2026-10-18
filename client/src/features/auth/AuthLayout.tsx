import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Logo } from '../../components/common/Logo';
import { Card } from '../../components/ui/card';

/** Two-column auth layout: the form, and a quiet reassurance panel. */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  aside,
}: {
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <div className="mm-container flex min-h-dvh flex-col py-6">
        <header className="flex items-center justify-between gap-4">
          <Link to="/" className="rounded-control" aria-label="MindMate AI home">
            <Logo />
          </Link>
          <Link
            to="/about"
            className="text-sm text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
          >
            About MindMate
          </Link>
        </header>

        <main className="flex flex-1 items-center py-8">
          <div className="mx-auto grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
            <section className="hidden lg:block">
              <h2 className="font-display text-3xl font-semibold text-ink">{title}</h2>
              <p className="mm-prose mt-3 text-muted">{subtitle}</p>
              <div className="mt-8 space-y-4">{aside}</div>
            </section>

            <Card padding="lg" className="mx-auto w-full max-w-md">
              <div className="mb-6 space-y-2 lg:hidden">
                <h1 className="font-display text-2xl font-semibold text-ink">{title}</h1>
                <p className="text-sm text-muted">{subtitle}</p>
              </div>
              {children}
              {footer ? <div className="mt-6 border-t border-line pt-5 text-sm text-muted">{footer}</div> : null}
            </Card>
          </div>
        </main>

        <footer className="text-center text-xs text-subtle">
          MindMate AI supports your learning. It does not replace your teachers, and it is not medical advice.
        </footer>
      </div>
    </div>
  );
}

export function AuthAside({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 rounded-card border border-line bg-surface/70 p-4">
      <span aria-hidden="true" className="rounded-xl bg-primary-quiet p-2 text-primary">
        {icon}
      </span>
      <div className="space-y-1">
        <p className="text-sm font-medium text-ink">{title}</p>
        <p className="text-sm text-muted">{children}</p>
      </div>
    </div>
  );
}
