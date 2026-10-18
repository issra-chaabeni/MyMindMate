import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const clientRoot = import.meta.dirname;

export default defineConfig(({ mode }) => {
  // Values are read from the repository root .env as well as client/.env.
  const env = loadEnv(mode, path.resolve(clientRoot, '..'), '');
  const apiTarget = env.BACKEND_URL || 'http://127.0.0.1:4000';

  /** Freebuff preview VMs expect the frontend dev server on port 3000. */
  const devPort = 3000;
  const previewPort = 3000;

  /** Hosts allowed to reach the dev server. Vite blocks unknown Host headers by
   *  default, so a preview hostname must be listed explicitly. Vite's own
   *  `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` variable is honoured as well.
   */
  const allowedHosts = `${process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS ?? ''},${env.ALLOWED_HOSTS ?? ''}`
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': path.resolve(clientRoot, 'src') },
    },
    server: {
      host: '0.0.0.0',
      port: devPort,
      strictPort: true,
      ...(allowedHosts.length > 0 ? { allowedHosts } : {}),
      proxy: {
        // The client talks to /api on its own origin, so cookies stay first-party.
        '/api': { target: apiTarget, changeOrigin: true },
      },
    },
    preview: {
      host: '0.0.0.0',
      port: previewPort,
      strictPort: true,
      ...(allowedHosts.length > 0 ? { allowedHosts } : {}),
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      // The remaining single bundle is React + router + Radix + query client.
      chunkSizeWarningLimit: 1200,
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./vitest.setup.ts'],
      css: false,
      include: ['src/**/*.test.{ts,tsx}'],
      restoreMocks: true,
    },
  };
});
