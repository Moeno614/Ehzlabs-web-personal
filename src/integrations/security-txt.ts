import type { AstroIntegration } from 'astro';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Text of /.well-known/security.txt (RFC 9116). It must expire within a year, so it lasts as long as a build is reasonably fresh. */
export function securityTxt(email: string, siteUrl: string, now = new Date()): string {
  const expires = new Date(now.getTime() + 330 * 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
  return [
    `Contact: mailto:${email}`,
    `Expires: ${expires}`,
    'Preferred-Languages: en',
    `Canonical: ${new URL('/.well-known/security.txt', siteUrl).href}`,
    `Policy: ${new URL('/trust#report-a-vulnerability', siteUrl).href}`,
    '',
  ].join('\n');
}

/** Writes the file only when there is a real address in it. An invalid file is worse than none. */
export const securityContact = (email: string): AstroIntegration => {
  let siteUrl: string | undefined;
  return {
    name: 'security-txt',
    hooks: {
      'astro:config:done': ({ config }) => {
        siteUrl = config.site;
      },
      'astro:build:done': ({ dir, logger }) => {
        if (!siteUrl || !email.includes('@')) {
          logger.info('No security.txt: it needs SITE_URL and the security address in src/site.ts.');
          return;
        }
        const folder = `${fileURLToPath(dir)}.well-known`;
        mkdirSync(folder, { recursive: true });
        writeFileSync(`${folder}/security.txt`, securityTxt(email, siteUrl));
      },
    },
  };
};
