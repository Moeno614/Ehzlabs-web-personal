import type { APIRoute } from 'astro';
import { site as facts } from '../site.ts';

// Crawlers may fetch pages even while the site is a draft: they have to read
// the noindex mark on each page to obey it.
export const GET: APIRoute = ({ site }) => {
  const lines = ['User-agent: *', 'Allow: /', 'Disallow: /enquiry'];
  if (site && !facts.draft) lines.push('', `Sitemap: ${new URL('/sitemap.xml', site).href}`);
  return new Response(`${lines.join('\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
