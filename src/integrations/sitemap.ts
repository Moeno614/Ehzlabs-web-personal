import type { AstroIntegration } from 'astro';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Writes sitemap.xml from the built pages, so it cannot disagree with them: a
 * page is listed when it may be indexed and is its own canonical address.
 * Without a site address, or while the site is a draft, there is no sitemap.
 */
export const sitemap = (): AstroIntegration => ({
  name: 'sitemap',
  hooks: {
    'astro:build:done': ({ dir, logger }) => {
      const root = fileURLToPath(dir);
      const urls = globSync('**/*.html', { cwd: root }).flatMap((file) => {
        const html = readFileSync(root + file, 'utf8');
        const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
        if (!canonical || html.includes('content="noindex"')) return [];
        const path = `/${file.replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '')}`;
        return new URL(canonical).pathname === path ? [canonical] : [];
      });
      if (urls.length === 0) {
        logger.info('No sitemap: the site is a draft or has no address yet.');
        return;
      }
      const items = urls.sort().map((url) => `  <url><loc>${url}</loc></url>`);
      writeFileSync(
        `${root}sitemap.xml`,
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items.join('\n')}\n</urlset>\n`,
      );
      logger.info(`Sitemap lists ${urls.length} pages.`);
    },
  },
});
