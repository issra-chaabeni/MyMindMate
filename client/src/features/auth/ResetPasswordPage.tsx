import { zodResolver } from '@hookform/resolvers/zod';
import { Check, LockKeyhole, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '../../components/ui/button';
import { Field, PasswordInput } from '../../components/ui/field';
import { Alert } from '../../components/ui/feedback';
import { api, ApiError } from '../../lib/api';
import { AuthAside, AuthLayout } from './AuthLayout';

const MIN_LENGTH = 10;

const schema = z
  .object({
    password: z
      .string()
      .min(MIN_LENGTH, `Use at least ${MIN_LENGTH} characters.`)
      .regex(/[a-zA-Z]/, 'Include at least one letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords do not match.',
  });

type FormValues = z.infer<typeof schema>;

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { password: '', confirmPassword: '' } });

  const password = watch('password') ?? '';
  const checks = [
    { label: `At least ${MIN_LENGTH} characters`, met: password.length >= MIN_LENGTH },
    { label: 'Contains a letter', met: /[a-zA-Z]/.test(password) },
    { label: 'Contains a number', met: /[0-9]/.test(password) },
  ];

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await api.auth.resetPassword({ token, password: values.password, confirmPassword: values.confirmPassword });
      toast.success('Your password has been changed. You can sign in now.');
      navigate('/sign-in', { replace: true });
    } catch (error) {
      setFormError(
        error instanceof ApiError
          ? error.message
          : 'We could not reset your password. Please request a new link.',
      );
    }
  });

  const aside = (
    <>
      <AuthAside icon={<ShieldCheck className="size-4" />} title="Sessions are cleared">
        Changing your password through a reset link signs out every existing session, including any you had forgotten
        about.
      </AuthAside>
      <AuthAside icon={<LockKeyhole className="size-4" />} title="Stored securely">
        Your password is hashed with Argon2id. Nobody — including us — can read it.
      </AuthAside>
    </>
  );

  if (!token) {
    return (
      <AuthLayout
        title="That link is incomplete"
        subtitle="A password reset link needs its token to be valid."
        aside={aside}
      >
        <div className="space-y-5">
          <Alert tone="warning" title="Missing reset token">
            Open the link from your email again, or request a new one.
          </Alert>
          <Button block onClick={() => navigate('/forgot-password')}>
            Request a new link
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Pick something you have not used before. Every other device will be signed out once you save it."
      aside={aside}
      footer={
        <>
          Need a new link?{' '}
          <Link className="font-medium text-primary underline underline-offset-4" to="/forgot-password">
            Request another
          </Link>
        </>
      }
    >
      <form className="space-y-5" onSubmit={onSubmit} noValidate>
        {formError ? (
          <Alert tone="danger" title="Could not reset your password" role="alert">
            {formError}
          </Alert>
        ) : null}

        <Field label="New password" error={errors.password?.message} required>
          {({ id, describedBy, invalid }) => (
            <PasswordInput
              id={id}
              autoComplete="new-password"
              autoFocus
              placeholder={`At least ${MIN_LENGTH} characters`}
              aria-describedby={describedBy}
              invalid={invalid}
              {...register('password')}
            />
          )}
        </Field>

        {password.length > 0 ? (
          <ul className="space-y-1.5 rounded-control bg-surface-2 px-3.5 py-3 text-sm">
            {checks.map((check) => (
              <li key={check.label} className="flex items-center gap-2">
                <span aria-hidden="true" className={check.met ? 'text-success' : 'text-subtle'}>
                  {check.met ? <Check className="size-4" /> : <X className="size-4" />}
                </span>
                <span className={check.met ? 'text-ink' : 'text-subtle'}>{check.label}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <Field label="Confirm new password" error={errors.confirmPassword?.message} required>
          {({ id, describedBy, invalid }) => (
            <PasswordInput
              id={id}
              autoComplete="new-password"
              placeholder="Type it once more"
              aria-describedby={describedBy}
              invalid={invalid}
              {...register('confirmPassword')}
            />
          )}
        </Field>

        <Button type="submit" block size="lg" loading={isSubmitting}>
          Save new password
        </Button>
      </form>
    </AuthLayout>
  );
}
