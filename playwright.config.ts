import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  // Kept apart from the site build below, because Playwright empties this folder when it starts.
  outputDir: 'test-results/runs',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 20_000,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'line',
  use: { baseURL: 'http://localhost:4179', trace: 'retain-on-failure', locale: 'en-GB' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  // Tests run against the production build, so the security policy is exercised too.
  webServer: {
    command: 'npx vite build --outDir test-results/site --emptyOutDir && npx vite preview --outDir test-results/site --port 4179 --strictPort --bypass-lock',
    url: 'http://localhost:4179', reuseExistingServer: false, timeout: 60_000,
  },
});
