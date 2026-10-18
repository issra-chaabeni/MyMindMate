import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { App } from './App';
import { AppearanceProvider } from './providers/AppearanceProvider';
import { AudioProvider } from './providers/AudioProvider';
import { AuthProvider } from './providers/AuthProvider';
import './styles/index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A calm app should not refetch aggressively on every window focus.
      refetchOnWindowFocus: false,
      staleTime: 30_000,
      retry: (failureCount, error) => {
        const status = (error as { status?: number }).status;
        // Never retry authentication or validation failures.
        if (status && status >= 400 && status < 500) return false;
        return failureCount < 2;
      },
    },
    mutations: { retry: 0 },
  },
});

const container = document.getElementById('root');
if (!container) throw new Error('Root element is missing from index.html');

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AppearanceProvider>
        <AuthProvider>
          <AudioProvider>
            <BrowserRouter>
              <App />
              <Toaster
                position="bottom-center"
                closeButton
                toastOptions={{
                  className: 'rounded-control! border! border-line! bg-surface! text-ink! text-sm!',
                }}
              />
            </BrowserRouter>
          </AudioProvider>
        </AuthProvider>
      </AppearanceProvider>
    </QueryClientProvider>
  </StrictMode>,
);
