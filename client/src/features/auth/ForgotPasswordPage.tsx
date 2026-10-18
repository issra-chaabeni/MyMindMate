import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Mail } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/ui/button';
import { Field, TextInput } from '../../components/ui/field';
import { Alert } from '../../components/ui/feedback';
import { api, ApiError } from '../../lib/api';
import { AuthAside, AuthLayout } from './AuthLayout';

const schema = z.object({
  email: z.email('Please enter a valid email address.'),
});

type FormValues = z.infer<typeof schema>;

export function ForgotPasswordPage() {
  const [sent, setSent] = useState<{
    message: string;
    notice?: string;
    developmentResetUrl?: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await api.auth.forgotPassword(values.email);
      setSent(result);
    } catch (error) {
      // The endpoint always answers 200 for valid input, so a failure here means
      // the request itself failed - not that the address is unknown.
      setSent({
        message:
          error instanceof ApiError && error.status !== 422
            ? error.message
            : 'We could not send that request. Please try again in a moment.',
      });
    }
  });

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Tell us your email address and we will send a single-use link. Nothing about your account changes until you use it."
      aside={
        <>
          <AuthAside icon={<KeyRound className="size-4" />} title="One link, one hour">
            Reset links expire and can only be used once. Asking again replaces any earlier link.
          </AuthAside>
          <AuthAside icon={<Mail className="size-4" />} title="We keep the answer the same">
            The response never says whether an address is registered, so nobody can use this page to find out.
          </AuthAside>
        </>
      }
      footer={
        <>
          Remembered it?{' '}
          <Link className="font-medium text-primary underline underline-offset-4" to="/sign-in">
            Back to sign in
          </Link>
        </>
      }
    >
      {sent ? (
        <div className="space-y-4">
          <Alert tone="success" title="Request received">
            {sent.message}
          </Alert>

          {sent.notice ? <Alert tone="info">{sent.notice}</Alert> : null}

          {sent.developmentResetUrl ? (
            <Alert tone="accent" title="Local development only">
              <p className="mb-2">
                No email provider is configured on this server, so the link is shown here instead of being sent. This
                never happens in production.
              </p>
              <Link className="font-medium text-primary underline underline-offset-4" to={sent.developmentResetUrl.replace(/^https?:\/\/[^/]+/, '')}>
                Open the reset link
              </Link>
            </Alert>
          ) : null}

          <Button variant="outline" block onClick={() => setSent(null)}>
            Send to a different address
          </Button>
        </div>
      ) : (
        <form className="space-y-5" onSubmit={onSubmit} noValidate>
          <Field
            label="Email address"
            error={errors.email?.message}
            hint="Use the address you registered with."
            required
          >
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

          <Button type="submit" block size="lg" loading={isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}

      {sent && getValues('email') ? (
        <p className="mt-4 text-xs text-subtle">Requested for {getValues('email')}.</p>
      ) : null}
    </AuthLayout>
  );
}
