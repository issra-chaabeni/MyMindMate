import * as Dialog from '@radix-ui/react-dialog';
import {
  Bookmark,
  BookOpen,
  HeartPulse,
  Home,
  LineChart,
  ListTodo,
  LogOut,
  Menu,
  Music,
  Settings as SettingsIcon,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useTranslation } from '../../i18n';
import { cn, initials } from '../../lib/utils';
import { useAuth } from '../../providers/AuthProvider';
import { Logo } from '../common/Logo';
import { Button } from '../ui/button';
import { Menu as DropdownMenu } from '../ui/overlay';
import { PlayerBar } from './PlayerBar';

interface NavEntry {
  to: string;
  labelKey:
    | 'nav.home'
    | 'nav.assistant'
    | 'nav.planner'
    | 'nav.music'
    | 'nav.mood'
    | 'nav.progress'
    | 'nav.saved'
    | 'nav.settings';
  icon: typeof Home;
  /** Short helper shown in the mobile drawer. */
  hint: string;
}

const NAVIGATION: NavEntry[] = [
  { to: '/dashboard', labelKey: 'nav.home', icon: Home, hint: 'Today, at a glance' },
  { to: '/assistant', labelKey: 'nav.assistant', icon: Sparkles, hint: 'Explain, summarise, quiz' },
  { to: '/planner', labelKey: 'nav.planner', icon: ListTodo, hint: 'Tasks and focus sessions' },
  { to: '/music', labelKey: 'nav.music', icon: Music, hint: 'Soundscapes and presets' },
  { to: '/mood', labelKey: 'nav.mood', icon: HeartPulse, hint: 'Optional check-in' },
  { to: '/progress', labelKey: 'nav.progress', icon: LineChart, hint: 'Your own study history' },
  { to: '/saved', labelKey: 'nav.saved', icon: Bookmark, hint: 'Summaries and flashcards' },
  { to: '/settings', labelKey: 'nav.settings', icon: SettingsIcon, hint: 'Comfort, account, privacy' },
];

export function AppShell() {
  const { t } = useTranslation();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const activeEntry = NAVIGATION.find((entry) => location.pathname.startsWith(entry.to));

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      toast.success('Signed out. Your work is saved.');
      navigate('/', { replace: true });
    } catch {
      toast.error('We could not sign you out. Please try again.');
    } finally {
      setSigningOut(false);
    }
  };

  const navLink = (entry: NavEntry, onNavigate?: () => void) => {
    const Icon = entry.icon;
    return (
      <NavLink
        key={entry.to}
        to={entry.to}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            'group flex items-start gap-3 rounded-control px-3 py-2.5 text-sm transition-colors',
            'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
            isActive
              ? 'bg-primary-quiet font-medium text-ink'
              : 'text-muted hover:bg-surface-2 hover:text-ink',
          )
        }
      >
        {({ isActive }) => (
          <>
            <Icon
              aria-hidden="true"
              className={cn('mt-0.5 size-4.5 shrink-0', isActive ? 'text-primary' : 'text-subtle')}
              strokeWidth={1.8}
            />
            <span className="min-w-0">
              <span className="block truncate">{t(entry.labelKey)}</span>
              <span className="block truncate text-xs text-subtle">{entry.hint}</span>
            </span>
          </>
        )}
      </NavLink>
    );
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:shadow-[var(--shadow-lifted)]"
      >
        {t('a11y.skipToContent')}
      </a>

      <div className="flex flex-1">
        {/* Desktop sidebar */}
        <aside className="hidden w-72 shrink-0 border-e border-line bg-surface/70 px-4 py-5 lg:flex lg:flex-col">
          <NavLink to="/dashboard" className="rounded-control px-2 py-1" aria-label="MindMate AI home">
            <Logo showTagline />
          </NavLink>

          <nav aria-label="Main" className="mt-6 flex flex-1 flex-col gap-1">
            {NAVIGATION.map((entry) => navLink(entry))}
          </nav>

          <div className="mt-5 border-t border-line pt-4">
            <p className="mb-3 px-1 text-sm text-subtle">
              Your pace is allowed to be different. Nothing here expires or punishes a quiet week.
            </p>
            <DropdownMenu
              label="Account menu"
              trigger={
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-control px-2 py-2 text-start transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-quiet text-sm font-medium text-ink"
                  >
                    {initials(user?.name ?? 'M')}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{user?.name}</span>
                    <span className="block truncate text-xs text-subtle">{user?.email}</span>
                  </span>
                </button>
              }
              items={[
                { label: 'Profile and settings', icon: <SettingsIcon className="size-4" />, onSelect: () => navigate('/settings') },
                { label: 'Saved materials', icon: <Bookmark className="size-4" />, onSelect: () => navigate('/saved') },
                { label: t('action.signOut'), icon: <LogOut className="size-4" />, onSelect: () => void handleSignOut() },
              ]}
            />
          </div>
        </aside>

        {/* Content column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile top bar */}
          <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur lg:hidden">
            <div className="mm-container flex h-16 items-center justify-between gap-3">
              <NavLink to="/dashboard" className="rounded-control" aria-label="MindMate AI home">
                <Logo size={30} />
              </NavLink>
              <div className="flex items-center gap-2">
                <span className="hidden text-sm text-muted sm:block">{activeEntry ? t(activeEntry.labelKey) : ''}</span>
                <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
                  <Dialog.Trigger asChild>
                    <Button variant="outline" size="icon" aria-label={t('action.openMenu')}>
                      <Menu aria-hidden className="size-5" />
                    </Button>
                  </Dialog.Trigger>
                  <Dialog.Portal>
                    <Dialog.Overlay className="fixed inset-0 z-40 bg-charcoal/35" />
                    <Dialog.Content className="fixed inset-y-0 end-0 z-50 flex w-[min(20rem,88vw)] flex-col overflow-y-auto border-s border-line bg-surface p-4 shadow-[var(--shadow-lifted)]">
                      <div className="flex items-center justify-between">
                        <Dialog.Title className="font-display text-base font-semibold">{t('app.name')}</Dialog.Title>
                        <Dialog.Close asChild>
                          <button
                            type="button"
                            aria-label={t('action.close')}
                            className="rounded-lg p-2 text-subtle hover:bg-surface-2 hover:text-ink"
                          >
                            <X aria-hidden className="size-4" />
                          </button>
                        </Dialog.Close>
                      </div>
                      <Dialog.Description className="mt-1 text-xs text-subtle">{t('app.tagline')}</Dialog.Description>

                      <nav aria-label="Main" className="mt-5 flex flex-1 flex-col gap-1">
                        {NAVIGATION.map((entry) => navLink(entry, () => setDrawerOpen(false)))}
                      </nav>

                      <div className="mt-4 border-t border-line pt-4">
                        <div className="flex items-center gap-3 px-1">
                          <span
                            aria-hidden="true"
                            className="grid size-9 place-items-center rounded-full bg-accent-quiet text-sm font-medium"
                          >
                            {initials(user?.name ?? 'M')}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">{user?.name}</p>
                            <p className="truncate text-xs text-subtle">{user?.email}</p>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          block
                          className="mt-3"
                          loading={signingOut}
                          onClick={() => void handleSignOut()}
                          icon={<LogOut aria-hidden className="size-4" />}
                        >
                          {t('action.signOut')}
                        </Button>
                      </div>
                    </Dialog.Content>
                  </Dialog.Portal>
                </Dialog.Root>
              </div>
            </div>
          </header>

          <main id="main-content" className="mm-container w-full flex-1 py-6 sm:py-8" tabIndex={-1}>
            <Outlet />
          </main>
        </div>
      </div>

      <PlayerBar />
    </div>
  );
}

/** Consistent page heading used by every authenticated page. */
export function PageHeader({
  title,
  description,
  action,
  eyebrow,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  eyebrow?: string;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
      <div className="min-w-0 space-y-1.5">
        {eyebrow ? (
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-primary">
            <BookOpen aria-hidden className="size-3.5" />
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-display text-2xl font-semibold text-ink sm:text-3xl">{title}</h1>
        {description ? <p className="mm-prose text-sm text-muted sm:text-[0.95rem]">{description}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
    </header>
  );
}
