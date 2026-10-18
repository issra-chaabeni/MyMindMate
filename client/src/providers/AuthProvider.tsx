import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from '../lib/api';
import type { PublicConfig, User } from '../types/api';
import { useAppearance } from './AppearanceProvider';

interface AuthContextValue {
  user: User | null;
  config: PublicConfig | null;
  /** True until the initial session check completes. */
  loading: boolean;
  isAuthenticated: boolean;
  needsOnboarding: boolean;
  signIn: (email: string, password: string, rememberMe: boolean) => Promise<User>;
  signUp: (input: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    acceptedTerms: boolean;
  }) => Promise<User>;
  signOut: () => Promise<void>;
  refresh: () => Promise<User | null>;
  /** Applies a user object returned by another endpoint (profile, onboarding). */
  setUser: (user: User) => void;
  updatePreferences: (patch: Partial<Record<string, unknown>>) => Promise<User>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();
  const { hydrate, setSyncing } = useAppearance();

  /** Account preferences win over local ones once we know who is signed in. */
  const applyUser = useCallback(
    (next: User | null) => {
      setUserState(next);
      setSyncing(Boolean(next));
      if (next) {
        hydrate({
          theme: next.preferences.theme,
          textSize: next.preferences.textSize,
          lineSpacing: next.preferences.lineSpacing,
          reducedMotion: next.preferences.reducedMotion,
          highContrast: next.preferences.highContrast,
          comfortableReadingWidth: next.preferences.comfortableReadingWidth,
          language: next.preferences.language,
        });
      }
    },
    [hydrate, setSyncing],
  );

  const refresh = useCallback(async () => {
    try {
      const { user: current } = await api.auth.me();
      applyUser(current);
      return current;
    } catch (error) {
      // A 401 simply means "not signed in" - anything else is a real problem.
      if (!(error instanceof ApiError) || !error.isUnauthenticated) {
        console.warn('Could not load the current session', error);
      }
      applyUser(null);
      return null;
    }
  }, [applyUser]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [, publicConfig] = await Promise.all([
        refresh(),
        api.config().catch(() => null),
      ]);
      if (cancelled) return;
      setConfig(publicConfig);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const signIn = useCallback(
    async (email: string, password: string, rememberMe: boolean) => {
      const { user: next } = await api.auth.login({ email, password, rememberMe });
      applyUser(next);
      return next;
    },
    [applyUser],
  );

  const signUp = useCallback<AuthContextValue['signUp']>(
    async (input) => {
      const { user: next } = await api.auth.register(input);
      applyUser(next);
      return next;
    },
    [applyUser],
  );

  const signOut = useCallback(async () => {
    await api.auth.logout();
    applyUser(null);
    // Drop every cached response so nothing from the previous account lingers.
    queryClient.clear();
  }, [applyUser, queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      config,
      loading,
      isAuthenticated: Boolean(user),
      needsOnboarding: Boolean(user && !user.onboardingCompleted),
      signIn,
      signUp,
      signOut,
      refresh,
      setUser: applyUser,
      updatePreferences: async (patch) => {
        const { user: next } = await api.profile.preferences(patch);
        applyUser(next);
        return next;
      },
    }),
    [user, config, loading, signIn, signUp, signOut, refresh, applyUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
