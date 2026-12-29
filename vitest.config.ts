import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/{core,simulator,web}/**/*.test.ts'],
        },
      },
      {
        // Server tests run inside the real Workers runtime, not Node.
        plugins: [cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' } })],
        test: { name: 'server', include: ['src/server/**/*.test.ts'] },
      },
    ],
  },
});
