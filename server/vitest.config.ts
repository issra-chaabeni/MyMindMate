import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths({ projects: ['./tsconfig.json'] })],
  test: {
    globals: true,
    environment: 'node',
    env: {
      NODE_ENV: 'test',
      // The embedded postgres on this VM runs on 55432 with two databases:
      // mindmate (dev) and mindmate_test (tests). Tests always use the test DB.
      DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:55432/mindmate_test?schema=public',
    },
    deps: {
      interopDefault: true,
    },
    include: ['src/__tests__/**/*.test.ts'],
    pool: 'forks',
  },
});
