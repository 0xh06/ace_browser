import { defineConfig, devices } from '@playwright/test';
import { platform } from 'node:os';

const isWindows = platform() === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['list'],
  ],
  timeout: 60000,
  expect: { timeout: 10000 },

  use: {
    baseURL: 'browser://newtab',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        headless: false,
        // Connect to Electron's remote debugging port
        launchOptions: {
          args: [
            '--remote-debugging-port=9222',
            '--no-sandbox',
            '--disable-setuid-sandbox',
          ],
        },
      },
    },
  ],

  webServer: {
    command: `${npmCmd} run dev`,
    url: 'http://localhost:9222/json/version',
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
    env: {
      ELECTRON_REMOTE_DEBUGGING_PORT: '9222',
    },
  },
});