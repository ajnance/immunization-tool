import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 3100);

// Screenshots for the labelled contact sheet (scripts/screenshots/). Not part of the e2e suite.
// Run: npx playwright test -c playwright.screenshots.config.ts && npx tsx scripts/screenshots/contact-sheet.ts
export default defineConfig({
  testDir: './scripts/screenshots',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices['Pixel 7'],
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
  },
  webServer: {
    command: `npx next dev --port ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
