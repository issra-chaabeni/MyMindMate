import { zodResolver } from '@hookform/resolvers/zod';
import { Leaf, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Checkbox, Field, PasswordInput, TextInput } from '../../components/ui/field';
import { Alert } from '../../components/ui/feedback';
import { Button } from '../../components/ui/button';
import { ApiError, API_URL } from '../../lib/api';
import { useAuth } from '../../providers/AuthProvider';
import { AuthAside, AuthLayout } from './AuthLayout';

const schema = z.object({
  email: z.email('Please enter a valid email address.'),
  password: z.string().min(1, 'Please enter your password.'),
});

type FormValues = z.infer<typeof schema>;

const OAUTH_ERRORS: Record<string, string> = {
  google_cancelled: 'Google sign-in was cancelled. You can try again or use your email and password.',
  google_state: 'That Google sign-in could not be verified. Please try again.',
  google_exchange: 'Google did not complete the sign-in. Please try again.',
  google_profile: 'Google did not share an email address, so we could not create a session.',
  account_disabled: 'That account has been disabled. Please contact support.',
};

export function SignInPage() {
  const { signIn, config } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [rememberMe, setRememberMe] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const oauthError = params.get('error');
  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const user = await signIn(values.email, values.password, rememberMe);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}.`);
      navigate(user.onboardingCompleted ? redirectTo : '/onboarding', { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        // Field-level issues are attached to the matching input when we can.
        for (const issue of error.issues) {
          if (issue.field === 'email' || issue.field === 'password') {
            setError(issue.field, { message: issue.message });
          }
        }
        setFormError(error.issues.length === 0 ? error.message : null);
      } else {
        setFormError('We could not reach the server. Check your connection and try again.');
      }
    }
  });

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to pick up exactly where you left off. Your tasks, sessions and saved material are waiting quietly."
      aside={
        <>
          <AuthAside icon={<Leaf className="size-4" />} title="Nothing is expiring">
            No streaks to break and no penalties for a quiet week. Your progress is simply recorded.
          </AuthAside>
          <AuthAside icon={<ShieldCheck className="size-4" />} title="Private by default">
            Your mood notes and conversations are yours alone. You can export or delete everything at any time.
          </AuthAside>
        </>
      }
      footer={
        <>
          New here?{' '}
          <Link className="font-medium text-primary underline underline-offset-4" to="/sign-up">
            Create an account
          </Link>
        </>
      }
    >
      <form className="space-y-5" onSubmit={onSubmit} noValidate>
        {oauthError && OAUTH_ERRORS[oauthError] ? (
          <Alert tone="warning" title="Google sign-in">
            {OAUTH_ERRORS[oauthError]}
          </Alert>
        ) : null}

        {formError ? (
          <Alert tone="danger" title="Could not sign you in" role="alert">
            {formError}
          </Alert>
        ) : null}

        <Field label="Email address" error={errors.email?.message} required>
          {({ id, describedBy, invalid }) => (
            <TextInput
              id={id}
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              aria-describedby={describedBy}
              invalid={invalid}
              {...register('email')}
            />
          )}
        </Field>

        <Field label="Password" error={errors.password?.message} required>
          {({ id, describedBy, invalid }) => (
            <PasswordInput
              id={id}
              autoComplete="current-password"
              placeholder="Your password"
              aria-describedby={describedBy}
              invalid={invalid}
              {...register('password')}
            />
          )}
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Checkbox
            checked={rememberMe}
            onChange={setRememberMe}
            label="Keep me signed in on this device"
          />
          <Link
            className="text-sm text-primary underline underline-offset-4"
            to="/forgot-password"
          >
            Forgot your password?
          </Link>
        </div>

        <Button type="submit" block size="lg" loading={isSubmitting} icon={<Lock aria-hidden className="size-4" />}>
          Sign in
        </Button>

        <GoogleButton enabled={Boolean(config?.googleAuthEnabled)} />
      </form>
    </AuthLayout>
  );
}

/**
 * The Google button is only active when the server reports OAuth as configured.
 * When it is not, it is disabled and explains exactly what is missing instead of
 * looking like a working sign-in that silently fails.
 */
export function GoogleButton({ enabled }: { enabled: boolean }) {
  if (!enabled) {
    return (
      <div className="space-y-2">
        <Button
          type="button"
          variant="outline"
          block
          disabled
          aria-describedby="google-disabled-note"
          title="Google sign-in is not configured on this server"
        >
          Continue with Google
        </Button>
        <p className="text-xs text-subtle" id="google-disabled-note">
          Google sign-in is not available on this deployment. An administrator can enable it by setting{' '}
          <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code>.
        </p>
      </div>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      block
      icon={<Sparkles aria-hidden className="size-4" />}
      onClick={() => {
        window.location.href = `${API_URL}/api/auth/google`;
      }}
    >
      Continue with Google
    </Button>
  );
}
