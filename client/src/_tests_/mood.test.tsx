import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BrowserRouter } from 'react-router-dom';
import { MoodPage } from '../features/mood/MoodPage';
import { AppearanceProvider } from '../providers/AppearanceProvider';
import { AudioProvider } from '../providers/AudioProvider';
import { AuthProvider } from '../providers/AuthProvider';

const apiMock = {
  moods: {
    catalogue: vi.fn().mockResolvedValue({ categories: [], items: [] }),
    list: vi.fn().mockResolvedValue({ items: [], meta: { total: 0, limit: 30, offset: 0 } }),
    summary: vi.fn().mockResolvedValue({ days: [], total: 0, note: '' }),
    create: vi.fn().mockResolvedValue({ moodId: '1', suggestions: [] }),
    remove: vi.fn().mockResolvedValue({ deleted: 1 }),
    clear: vi.fn().mockResolvedValue({ deleted: 0 }),
    latest: vi.fn().mockResolvedValue({ entry: null, checkedInToday: false }),
  },
  auth: {
    me: vi.fn().mockResolvedValue({ user: { id: 'u1', name: 'Test', email: 't@test.com', onboardingCompleted: true, preferences: {} } }),
    login: vi.fn(),
    logout: vi.fn(),
    register: vi.fn(),
  },
  config: vi.fn().mockResolvedValue({ googleAuthEnabled: false }),
  profile: {
    get: vi.fn().mockResolvedValue({ user: { id: 'u1', name: 'Test', email: 't@test.com', onboardingCompleted: true, preferences: {} } }),
    preferences: vi.fn(),
    update: vi.fn(),
  },
  music: {
    tracks: vi.fn().mockResolvedValue({ categories: [], items: [], groups: [] }),
    presets: vi.fn().mockResolvedValue({ presets: [] }),
    preset: vi.fn().mockResolvedValue({ preset: null, track: null, warning: null }),
    favourites: vi.fn().mockResolvedValue({ items: [] }),
    recent: vi.fn().mockResolvedValue({ items: [] }),
    recordPlay: vi.fn().mockResolvedValue({ recorded: true }),
  },
  post: vi.fn().mockResolvedValue({ data: { message: 'Recorded' } }),
};

vi.mock('../lib/api', () => ({
  __esModule: true,
  api: apiMock,
  default: apiMock,
  ApiError: class ApiError extends Error {},
  API_BASE: '',
  API_URL: '',
}));

function wrap(msx: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: 0 } },
  });
  return (
    <QueryClientProvider client={queryClient}>
      <AppearanceProvider>
        <AuthProvider>
          <AudioProvider>
            <BrowserRouter>{msx}</BrowserRouter>
          </AudioProvider>
        </AuthProvider>
      </AppearanceProvider>
    </QueryClientProvider>
  );
}

describe('MoodPage', () => {
  it('renders the prompt and the emotion scale', () => {
    render(wrap(<MoodPage />));

    expect(screen.getByText(/how are you feeling/i)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /great/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /rough/i })).toBeInTheDocument();
  });

  it('submits a mood selection to the API', async () => {
    const user = userEvent.setup();
    render(wrap(<MoodPage />));

    await user.click(screen.getByRole('radio', { name: /anxious/i }));
    await user.click(screen.getByRole('button', { name: /save this check-in/i }));

    expect(await screen.findByText(/thank you for checking in/i)).toBeInTheDocument();
  });
});
