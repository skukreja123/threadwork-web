import { defineConfig } from '@playwright/test';

// Browser tests: the built site against a stand-in backend (e2e/mock-api.mjs). Run with `npm run test:e2e`.
const API = 'http://localhost:4010';
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1300, height: 900 },
    trace: 'retain-on-failure',
    launchOptions: {
      // software 3D, so the 3D view runs on machines without a graphics card (like GitHub's)
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
      executablePath: process.env.PW_CHROME || undefined,
    },
  },
  webServer: [
    {
      command: 'node e2e/mock-api.mjs',
      url: API + '/api/products',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm run build && npx vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173',
      // a made-up client ID: the tests stand in for Google's script, so nothing reaches Google
      env: {
        VITE_API_URL: API,
        VITE_GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com',
        // the order flow is tested too, so the tests build with shirt orders open
        VITE_DELIVERY_OPEN: 'true',
      },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
