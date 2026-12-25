import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/*/src/**/*.test.ts',
      'apps/*/{src,worker}/**/*.test.{ts,tsx}',
      'scripts/*/*.test.mjs',
    ],
  },
});
