import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BrowserRouter } from 'react-router-dom';
import { Field, TextInput, PasswordInput } from '../components/ui/field';
import { SignInPage } from '../features/auth/SignInPage';
import { AuthLayout } from '../features/auth/AuthLayout';
import { AuthProvider } from '../providers/AuthProvider';
import { AppearanceProvider } from '../providers/AppearanceProvider';

vi.mock('../lib/api', () => ({
  __esModule: true,
  default: {
    auth: {
      me: vi.fn().mockRejectedValue({ status: 401 }),
    },
    config: vi.fn().mockResolvedValue({ googleAuthEnabled: false }),
    profile: {
      preferences: vi.fn(),
    },
  },
  ApiError: class ApiError extends Error {
    status = 401;
    code = 'UNAUTHENTICATED';
    issues = [];
    details = undefined;
    get isUnauthenticated() { return true; }
  },
  API_URL: '',
}));

function wrap(msx: React.ReactElement) {
  return (
    <BrowserRouter>
      <AuthLayout title="Test" subtitle="Test">
        {msx}
      </AuthLayout>
    </BrowserRouter>
  );
}

function wrapSignIn(msx: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: 0 } },
  });
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppearanceProvider>
          <AuthProvider>{msx}</AuthProvider>
        </AppearanceProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

describe('Field + inputs', () => {
  it('renders a label and an input wired together', () => {
    render(
      wrap(
        <Field label="Email address" required>
          {({ id, describedBy }) => (
            <TextInput id={id} type="email" aria-describedby={describedBy} data-testid="email-input" />
          )}
        </Field>,
      ),
    );

    expect(screen.getByText('Email address')).toBeInTheDocument();
    expect(screen.getByTestId('email-input')).toBeInTheDocument();
  });

  it('shows an error when the field is invalid', () => {
    render(
      wrap(
        <Field label="Password" error="That password is not correct.">
          {({ id, describedBy, invalid }) => (
            <PasswordInput id={id} aria-describedby={describedBy} invalid={invalid} data-testid="password-input" />
          )}
        </Field>,
      ),
    );

    expect(screen.getByText('That password is not correct.')).toBeInTheDocument();
    const input = screen.getByTestId('password-input');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows and hides the password with the reveal control', async () => {
    const user = userEvent.setup();
    render(
      wrap(
        <Field label="Password">
          {({ id }) => <PasswordInput id={id} data-testid="password-input" />}
        </Field>,
      ),
    );

    const input = screen.getByTestId('password-input');
    const button = screen.getByRole('button', { name: /show password/i });

    expect(input).toHaveAttribute('type', 'password');

    await user.click(button);
    expect(input).toHaveAttribute('type', 'text');
    expect(button).toHaveAccessibleName(/hide password/i);
  });
});

describe('SignInPage form', () => {
  it('shows the sign in form with email, password, remember me and submit', () => {
    render(wrapSignIn(<SignInPage />));

    expect(screen.getAllByText(/Welcome back/i).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getAllByLabelText(/password/i)[0]).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /keep me signed in/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
  });

  it('shows the Google button as disabled when OAuth is not configured', () => {
    render(wrapSignIn(<SignInPage />));

    const googleButton = screen.getByRole('button', { name: /continue with google/i });
    expect(googleButton).toBeInTheDocument();
    expect(googleButton).toBeDisabled();
  });

  it('validates email and password inline', async () => {
    const user = userEvent.setup();
    render(wrapSignIn(<SignInPage />));

    const submitButton = screen.getByRole('button', { name: /sign in/i });

    await user.click(submitButton);

    expect(await screen.findByText(/please enter a valid email address/i)).toBeInTheDocument();
    expect(await screen.findByText(/please enter your password/i)).toBeInTheDocument();
  });
});
