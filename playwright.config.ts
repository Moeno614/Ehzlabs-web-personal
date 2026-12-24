import { defineConfig } from '@playwright/test';
import { fixtures, site } from './tests/servers.ts';

const browser = process.env['BROWSER'] as 'firefox' | 'webkit' | undefined;

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  workers: 6,
  timeout: 20_000,
  reporter: [['list', { printSteps: false }]],
  use: {
    baseURL: site.url,
    // The installed Google Chrome, so no separate browser download is needed.
    // BROWSER=firefox or BROWSER=webkit runs the same tests there.
    ...(browser ? { browserName: browser } : { channel: 'chrome' }),
  },
  // `npm run test:pages` builds both sites first.
  webServer: [site, fixtures].map(({ url, dir, env }) => ({
    command: `node server/index.ts ${dir}`,
    url,
    reuseExistingServer: false,
    env,
  })),
});
