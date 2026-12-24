// Measures the built site and writes the figures shown in the site passport on
// /trust. Run `npm run build:passport` first, then rebuild after measuring.
import { chromium } from '@playwright/test';
import { passport, testServer } from './test-server.ts';
import { globSync, readFileSync, writeFileSync } from 'node:fs';

const file = 'src/data/site-passport.json';
const server = await testServer(passport);
const base = server.url;
try {
  const browser = await chromium.launch({ channel: 'chrome' });
  const paths = globSync('**/*.html', { cwd: `${passport.dir}/client` }).map((name) => `/${name.replace(/\/?index\.html$|\.html$/, '')}`);
  let homepageBytes = 0;
  let scriptBytes = 0;
  let thirdPartyRequests = 0;
  let cookies = 0;
  const visit = async (path: string) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const sizes: Promise<void>[] = [];
    page.on('request', (request) => {
      if (!request.url().startsWith(base)) thirdPartyRequests += 1;
    });
    page.on('requestfinished', (request) => {
      if (path !== '/') return;
      sizes.push(
        request.sizes().then(({ responseBodySize }) => {
          homepageBytes += responseBodySize;
          if (request.resourceType() === 'script') scriptBytes += responseBodySize;
        }),
      );
    });
    await page.goto(base + path, { waitUntil: 'networkidle' });
    await Promise.all(sizes);
    cookies += (await context.cookies()).length;
    await context.close();
  };
  const waiting = [...paths];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let path = waiting.pop(); path; path = waiting.pop()) await visit(path);
  }));
  await browser.close();
  // Set by hand: the date of the last outside audit, and of the last accessibility tests.
  const { lastAudit, accessibilityTestedOn } = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string | null>;
  const measured = {
    measuredOn: new Date().toISOString().slice(0, 10),
    homepageBytes, scriptBytes, thirdPartyRequests, cookies, pages: paths.length, lastAudit, accessibilityTestedOn,
  };
  writeFileSync(file, `${JSON.stringify(measured, null, 2)}\n`);
  console.log(measured);
} finally {
  await server.close();
}
