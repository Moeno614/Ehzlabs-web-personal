// Draws the pictures shown when a page is shared: one per header colour, saved
// in public/social. Run it again after changing the wordmark or the colours.
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';

const font = readFileSync('node_modules/@fontsource-variable/geologica/files/geologica-latin-wght-normal.woff2').toString('base64');
const pictures = {
  weld: { text: 'Trusted data for physical products', back: '#f4c430', ink: '#1b2250' },
  night: { text: 'Products, ready now', back: '#1b2250', ink: '#fff' },
  dusk: { text: 'Services, built with you', back: '#37418a', ink: '#fff' },
  far: { text: 'Research, further out', back: '#5963a8', ink: '#fff' },
};
mkdirSync('public/social', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const [name, { text, back, ink }] of Object.entries(pictures)) {
  await page.setContent(`<style>
    @font-face { font-family: G; src: url(data:font/woff2;base64,${font}); font-weight: 100 900 }
    body { margin: 0; height: 630px; display: grid; grid-template-rows: 1fr 46px 70px 120px; font-family: G; background: ${back}; color: ${ink} }
    main { display: flex; flex-direction: column; justify-content: space-between; padding: 56px 72px 40px }
    p { margin: 0; font-size: 34px; font-weight: 600 }
    h1 { margin: 0; max-width: 9em; font-size: 92px; font-weight: 560; letter-spacing: -.03em; line-height: 1 }
  </style><main><p>Eurasian Horizon</p><h1>${text}</h1></main>
  ${name === 'weld' ? '<i style="background:#5963a8"></i><i style="background:#37418a"></i><i style="background:#1b2250"></i>' : ''}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/social/${name}.png` });
}
await browser.close();
