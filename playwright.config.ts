import { defineConfig, devices } from '@playwright/test';

/** Set BASE_URL to run the same tests against the deployed site. */
const deployedUrl = process.env.BASE_URL;
const localUrl = 'http://localhost:4173';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: deployedUrl ?? localUrl, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'small', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 } } },
  ],
  webServer: deployedUrl
    ? undefined
    : {
        command: 'npm run build && npx vite preview --port 4173 --strictPort',
        url: `${localUrl}/api/health`,
        reuseExistingServer: false,
        timeout: 120_000,
      },
});
