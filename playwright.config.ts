import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const HOST = '127.0.0.1';
const BASE_URL = `http://${HOST}:${PORT}`;

const chromiumLaunchOptions = {
  // WebGL2 in headless senza GPU: SwiftShader (stesso ambiente della QA #11).
  args: ['--enable-unsafe-swiftshader'],
};

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        launchOptions: chromiumLaunchOptions,
      },
    },
    {
      name: 'mobile',
      use: {
        ...devices['Pixel 7'],
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        launchOptions: chromiumLaunchOptions,
      },
    },
  ],
  webServer: {
    // Gli E2E girano sempre contro la build di produzione servita da `vite preview`.
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort --host ${HOST}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
