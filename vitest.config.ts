import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __TEST__: 'true', __WEB__: 'false' },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'jsdom',
    globals: true,
  },
});
