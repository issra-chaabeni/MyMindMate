import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { LoadingPage } from './components/ui/feedback';
import { AboutPage } from './features/public/AboutPage';
import { LandingPage } from './features/public/LandingPage';
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage';
import { OnboardingPage } from './features/auth/OnboardingPage';
import { ResetPasswordPage } from './features/auth/ResetPasswordPage';
import { SignInPage } from './features/auth/SignInPage';
import { SignUpPage } from './features/auth/SignUpPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { MoodPage } from './features/mood/MoodPage';
import { MusicPage } from './features/music/MusicPage';
import { PlannerPage } from './features/planner/PlannerPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { useAuth } from './providers/AuthProvider';

/**
 * Pages with heavy dependencies (the charts library and the markdown renderer)
 * are split out of the initial bundle so the first paint stays quick.
 */
const AssistantPage = lazy(() =>
  import('./features/ai/AssistantPage').then((module) => ({ default: module.AssistantPage })),
);
const ProgressPage = lazy(() =>
  import('./features/progress/ProgressPage').then((module) => ({ default: module.ProgressPage })),
);
const SavedMaterialsPage = lazy(() =>
  import('./features/saved/SavedMaterialsPage').then((module) => ({ default: module.SavedMaterialsPage })),
);

/** Blocks private pages and remembers where the student was heading. */
function RequireAuth({ children, allowOnboarding = false }: { children: React.ReactNode; allowOnboarding?: boolean }) {
  const { user, loading, needsOnboarding } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingPage label="Checking your session…" />;
  if (!user) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  // A brand-new account finishes onboarding before anything else.
  if (needsOnboarding && !allowOnboarding) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

/** Public pages redirect signed-in students to their dashboard. */
function PublicOnly({ children }: { children: React.ReactNode }) {
  const { user, loading, needsOnboarding } = useAuth();
  if (loading) return <LoadingPage />;
  if (user) return <Navigate to={needsOnboarding ? '/onboarding' : '/dashboard'} replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/about" element={<AboutPage />} />

      <Route
        path="/sign-in"
        element={
          <PublicOnly>
            <SignInPage />
          </PublicOnly>
        }
      />
      <Route
        path="/sign-up"
        element={
          <PublicOnly>
            <SignUpPage />
          </PublicOnly>
        }
      />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route
        path="/onboarding"
        element={
          <RequireAuth allowOnboarding>
            <OnboardingPage />
          </RequireAuth>
        }
      />

      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route
          path="/assistant"
          element={
            <Suspense fallback={<LoadingPage label="Loading the assistant…" />}>
              <AssistantPage />
            </Suspense>
          }
        />
        <Route path="/planner" element={<PlannerPage />} />
        <Route path="/music" element={<MusicPage />} />
        <Route path="/mood" element={<MoodPage />} />
        <Route
          path="/progress"
          element={
            <Suspense fallback={<LoadingPage label="Loading your progress…" />}>
              <ProgressPage />
            </Suspense>
          }
        />
        <Route
          path="/saved"
          element={
            <Suspense fallback={<LoadingPage label="Loading your library…" />}>
              <SavedMaterialsPage />
            </Suspense>
          }
        />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
