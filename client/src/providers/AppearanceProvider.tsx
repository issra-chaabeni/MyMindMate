import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { APPEARANCE_KEY, readStorage, writeStorage } from '../lib/utils';
import type { Language, LineSpacing, TextSize, ThemeMode } from '../types/api';

export interface AppearancePreferences {
  theme: ThemeMode;
  textSize: TextSize;
  lineSpacing: LineSpacing;
  reducedMotion: boolean;
  highContrast: boolean;
  comfortableReadingWidth: boolean;
  language: Language;
}

const DEFAULTS: AppearancePreferences = {
  theme: 'system',
  textSize: 'md',
  lineSpacing: 'normal',
  reducedMotion: false,
  highContrast: false,
  comfortableReadingWidth: true,
  language: 'en',
};

interface AppearanceContextValue extends AppearancePreferences {
  /** The theme actually painted right now ('system' resolved). */
  resolvedTheme: 'light' | 'dark' | 'warm';
  /** True once preferences have been loaded from storage or the server. */
  ready: boolean;
  update: (patch: Partial<AppearancePreferences>, options?: { sync?: boolean }) => Promise<void>;
  /** Replaces local preferences without pushing to the server (used after sign-in). */
  hydrate: (preferences: Partial<AppearancePreferences>) => void;
  /** Whether the current student is signed in (drives whether we sync). */
  setSyncing: (syncing: boolean) => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

/** Applies preferences to <html> so CSS variables and the type scale react instantly. */
function applyToDocument(preferences: AppearancePreferences, resolvedTheme: string) {
  const root = document.documentElement;
  root.setAttribute('data-theme', resolvedTheme);
  root.setAttribute('data-theme-preference', preferences.theme);
  root.setAttribute('data-text-size', preferences.textSize);
  root.setAttribute('data-line-spacing', preferences.lineSpacing);
  root.setAttribute('data-contrast', preferences.highContrast ? 'high' : 'normal');
  root.setAttribute('data-reading-width', preferences.comfortableReadingWidth ? 'comfort' : 'wide');
  if (preferences.reducedMotion) root.setAttribute('data-reduced-motion', 'true');
  else root.removeAttribute('data-reduced-motion');
  root.setAttribute('lang', preferences.language);
  root.setAttribute('dir', preferences.language === 'ar' ? 'rtl' : 'ltr');
}

function systemTheme(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<AppearancePreferences>(() => ({
    ...DEFAULTS,
    ...readStorage<Partial<AppearancePreferences>>(APPEARANCE_KEY, {}),
  }));
  const [system, setSystem] = useState<'light' | 'dark'>(() => systemTheme());
  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const resolvedTheme = preferences.theme === 'system' ? system : preferences.theme;

  // Follow the operating system while the "system" theme is selected.
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent) => setSystem(event.matches ? 'dark' : 'light');
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
  }, []);

  useEffect(() => {
    applyToDocument(preferences, resolvedTheme);
    writeStorage(APPEARANCE_KEY, preferences);
    setReady(true);
  }, [preferences, resolvedTheme]);

  const update = useCallback(
    async (patch: Partial<AppearancePreferences>, options?: { sync?: boolean }) => {
      setPreferences((current) => {
        const next = { ...current, ...patch };
        applyToDocument(next, next.theme === 'system' ? systemTheme() : next.theme);
        writeStorage(APPEARANCE_KEY, next);
        return next;
      });

      const shouldSync = options?.sync ?? true;
      if (!shouldSync || !syncing) return;
      // Interface preferences are also stored on the account so they follow the
      // student between devices. A failure here must not break the UI.
      try {
        await api.profile.preferences(patch as Record<string, unknown>);
      } catch {
        /* kept locally; the next successful save will catch up */
      }
    },
    [syncing],
  );

  const hydrate = useCallback((incoming: Partial<AppearancePreferences>) => {
    setPreferences((current) => ({ ...current, ...incoming }));
  }, []);

  const value = useMemo<AppearanceContextValue>(
    () => ({ ...preferences, resolvedTheme, ready, update, hydrate, setSyncing }),
    [preferences, resolvedTheme, ready, update, hydrate],
  );

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance(): AppearanceContextValue {
  const context = useContext(AppearanceContext);
  if (!context) throw new Error('useAppearance must be used inside AppearanceProvider');
  return context;
}
