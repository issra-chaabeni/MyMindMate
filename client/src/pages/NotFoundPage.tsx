import { Compass, Home } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Logo } from '../components/common/Logo';
import { LinkButton } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { useAuth } from '../providers/AuthProvider';

const SUGGESTIONS = [
  { to: '/', label: 'Home' },
  { to: '/assistant', label: 'AI Study Assistant' },
  { to: '/planner', label: 'Study Planner' },
  { to: '/music', label: 'Study With Music' },
  { to: '/mood', label: 'Mood & Wellbeing' },
  { to: '/saved', label: 'Saved Materials' },
];

export function NotFoundPage() {
  const location = useLocation();
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-dvh">
      <div className="mm-container flex min-h-dvh max-w-2xl flex-col justify-center py-16">
        <Card padding="lg">
          <div className="flex items-center gap-3">
            <Logo size={32} />
          </div>

          <div className="mt-6 flex items-start gap-3">
            <span aria-hidden="true" className="rounded-xl bg-primary-quiet p-2.5 text-primary">
              <Compass className="size-5" />
            </span>
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-semibold text-ink">That page is not here</h1>
              <p className="text-sm text-muted">
                We could not find <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs">{location.pathname}</code>. It
                may have been moved, or the link may have a typo.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <LinkButton to={isAuthenticated ? '/dashboard' : '/'} icon={<Home aria-hidden className="size-4" />}>
              {isAuthenticated ? 'Back to your dashboard' : 'Back to the home page'}
            </LinkButton>
          </div>

          {isAuthenticated ? (
            <div className="mt-7 border-t border-line pt-5">
              <p className="text-sm font-medium text-ink">Or jump straight to something useful</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((item) => (
                  <li key={item.to}>
                    <Link
                      className="block rounded-control border border-line px-3.5 py-2.5 text-sm text-muted transition-colors hover:border-primary-soft hover:text-ink"
                      to={item.to}
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
