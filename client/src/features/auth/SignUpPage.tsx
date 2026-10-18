import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Sparkles, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '../../components/ui/button';
import { Checkbox, Field, PasswordInput, TextInput } from '../../components/ui/field';
import { Alert } from '../../components/ui/feedback';
import { ApiError } from '../../lib/api';
import { useAuth } from '../../providers/AuthProvider';
import { AuthAside, AuthLayout } from './AuthLayout';
import { GoogleButton } from './SignInPage';

const MIN_LENGTH = 10;

const schema = z
  .object({
    name: z.string().trim().min(2, 'Please tell us what to call you.').max(80, 'That name is too long.'),
    email: z.email('Please enter a valid email address.'),
    password: z
      .string()
      .min(MIN_LENGTH, `Use at least ${MIN_LENGTH} characters.`)
      .regex(/[a-zA-Z]/, 'Include at least one letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmPassword: z.string(),
    // Validated as a boolean so the form can start unchecked, then refined to true.
    acceptedTerms: z
      .boolean()
      .refine((value) => value === true, { error: 'Please accept the privacy policy to continue.' }),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords do not match.',
  });

type FormValues = z.infer<typeof schema>;

/** Live, specific feedback rather than a single vague strength score. */
function passwordChecks(password: string) {
  return [
    { label: `At least ${MIN_LENGTH} characters`, met: password.length >= MIN_LENGTH },
    { label: 'Contains a letter', met: /[a-zA-Z]/.test(password) },
    { label: 'Contains a number', met: /[0-9]/.test(password) },
  ];
}

export function SignUpPage() {
  const { signUp, config } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '', acceptedTerms: false },
  });

  const password = watch('password') ?? '';
  const terms = watch('acceptedTerms');
  const checks = passwordChecks(password);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const user = await signUp({
        name: values.name,
        email: values.email,
        password: values.password,
        confirmPassword: values.confirmPassword,
        acceptedTerms: true,
      });
      toast.success(`Welcome, ${user.name.split(' ')[0]}. Let's set things up.`);
      navigate('/onboarding', { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        for (const issue of error.issues) {
          if (['name', 'email', 'password', 'confirmPassword'].includes(issue.field)) {
            setError(issue.field as keyof FormValues, { message: issue.message });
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
      title="A calm place to study"
      subtitle="Create an account to keep your plans, sessions, soundscapes and saved material in one quiet space."
      aside={
        <>
          <AuthAside icon={<Sparkles className="size-4" />} title="An assistant that explains, not answers for you">
            Ask for a concept broken down, a flashcard set, or a quiz - always matched to your level.
          </AuthAside>
          <AuthAside icon={<Check className="size-4" />} title="You stay in control">
            Everything is editable, exportable and deletable. Skip anything during setup and change it later.
          </AuthAside>
        </>
      }
      footer={
        <>
          Already have an account?{' '}
          <Link className="font-medium text-primary underline underline-offset-4" to="/sign-in">
            Sign in
          </Link>
        </>
      }
    >
      <form className="space-y-5" onSubmit={onSubmit} noValidate>
        {formError ? (
          <Alert tone="danger" title="Could not create your account" role="alert">
            {formError}
          </Alert>
        ) : null}

        <Field
          label="What should we call you?"
          hint="This is only used to greet you inside the app."
          error={errors.name?.message}
          required
        >
          {({ id, describedBy, invalid }) => (
            <TextInput
              id={id}
              autoComplete="name"
              autoFocus
              placeholder="Your name or nickname"
              aria-describedby={describedBy}
              invalid={invalid}
              {...register('name')}
            />
          )}
        </Field>

        <Field label="Email address" error={errors.email?.message} required>
          {({ id, describedBy, invalid }) => (
            <TextInput
              id={id}
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              aria-describedby={describedBy}
              invalid={invalid}
              {...register('email')}
            />
          )}
        </Field>

        <Field
          label="Password"
          error={errors.password?.message}
          hint="Use a password you do not use anywhere else."
          required
        >
          {({ id, describedBy, invalid }) => (
            <PasswordInput
              id={id}
              autoComplete="new-password"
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
                <span
                  aria-hidden="true"
                  className={check.met ? 'text-success' : 'text-subtle'}
                >
                  {check.met ? <Check className="size-4" /> : <X className="size-4" />}
                </span>
                <span className={check.met ? 'text-ink' : 'text-subtle'}>
                  {check.label}
                  <span className="sr-only">{check.met ? ' - met' : ' - not met yet'}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        <Field label="Confirm password" error={errors.confirmPassword?.message} required>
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

        <div className="rounded-control border border-line bg-surface-2 px-3.5 py-3">
          <Checkbox
            checked={Boolean(terms)}
            onChange={(checked) => setValue('acceptedTerms', checked, { shouldValidate: true })}
            label={
              <>
                I accept the{' '}
                <Link className="underline underline-offset-4" to="/about">
                  privacy policy and terms
                </Link>
                .
              </>
            }
            hint="MindMate AI stores only what is needed to run your study space, and never sells your data."
          />
          {errors.acceptedTerms?.message ? (
            <p className="mt-2 text-sm text-danger" role="alert">
              {errors.acceptedTerms.message}
            </p>
          ) : null}
        </div>

        <Button type="submit" block size="lg" loading={isSubmitting} icon={<UserPlus aria-hidden className="size-4" />}>
          Create my account
        </Button>

        <GoogleButton enabled={Boolean(config?.googleAuthEnabled)} />
      </form>
    </AuthLayout>
  );
}
