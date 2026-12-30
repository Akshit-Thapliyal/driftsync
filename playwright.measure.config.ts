import { defineConfig, devices } from '@playwright/test';

/** Measurements run one at a time against a real server. They are not part of the normal tests. */
export default defineConfig({
  testDir: 'tests/measure',
  workers: 1,
  reporter: 'list',
  timeout: 90_000,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.BASE_URL ?? 'https://driftsync.akshit-thaps.workers.dev',
  },
});
