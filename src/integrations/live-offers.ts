import type { AstroIntegration } from 'astro';
import { globSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { z } from 'astro/zod';

const filled = z.string().trim().min(1).regex(/^[^\[\]]+$/);

/** Read source before the collection loader stops on the first missing review. */
export function checkOffers(env: NodeJS.ProcessEnv, entries?: Record<string, unknown>): void {
  if (env['SITE_LIVE'] !== 'true' || env['FIXTURES'] === 'true') return;
  if (!entries) {
    const files = globSync('src/content/offers/*.yaml').sort();
    entries = Object.fromEntries(files.map((file) => [file, parse(readFileSync(file, 'utf8'))]));
  }
  const problems: string[] = [];
  for (const [file, entry] of Object.entries(entries)) {
    const row = z.record(z.string(), z.unknown()).safeParse(entry);
    if (!row.success) {
      problems.push(`${file}: expected an offer`);
      continue;
    }
    const data = row.data;
    const missing: string[] = [];
    if (!z.iso.date().safeParse(data['reviewedOn']).success) missing.push('reviewedOn');
    if (!filled.safeParse(data['reviewedBy']).success) missing.push('reviewedBy');
    if (data['type'] === 'product' && data['readiness'] !== 'planned') {
      if (!filled.safeParse(data['version']).success) missing.push('version');
      if (!filled.safeParse(data['priceFrom']).success) missing.push('priceFrom');
    }
    if (missing.length) problems.push(`${file}: ${missing.join(', ')}`);
  }
  if (problems.length) throw new Error(`Complete these offer fields before launch:\n${problems.join('\n')}`);
}

export const liveOffers = (): AstroIntegration => ({
  name: 'live-offers',
  hooks: {
    'astro:config:setup': ({ command }) => {
      if (command === 'build') checkOffers(process.env);
    },
  },
});
