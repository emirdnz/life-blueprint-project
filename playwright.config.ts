import { defineConfig, devices } from '@playwright/test';

/** Uses the Chrome already installed on the machine — no browser download needed. */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5181', channel: 'chrome', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
  // Always the code under test: a server left running could be an older one.
  webServer: [
    {
      command: 'npm run build && npm run preview',
      url: 'http://localhost:5181',
      // Another address than the app's own, as when published.
      env: { VITE_API_URL: 'http://localhost:5182' },
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: 'npm run dev:api',
      url: 'http://localhost:5182/api/health',
      env: { FD_DATA: 'memory', SETUP_CODE: 'e2e-code' },
      reuseExistingServer: false,
    },
  ],
});
