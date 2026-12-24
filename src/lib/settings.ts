/** The purge starts an hour before midnight. It must never reach today's file. */
export function parseRetention(value: string | undefined, now = new Date()): number | null {
  if (value === undefined || value === '') return null;
  const days = Number(value);
  // Expiry dates in file names must fit a four-digit year.
  const last = (Date.parse('9999-12-31') - Date.parse(now.toISOString().slice(0, 10))) / 86_400_000;
  if (!/^\d+$/.test(value) || days < 2 || days > last)
    throw new Error('ENQUIRY_RETENTION_DAYS must be a whole number of at least 2 days with an expiry by 9999-12-31.');
  return days;
}

export function checkLaunchSettings(env: NodeJS.ProcessEnv): void {
  const site = env['SITE_URL'] ?? '';
  const url = URL.canParse(site) ? new URL(site) : undefined;
  if (!url || url.protocol !== 'https:' || !url.hostname.includes('.') || ![url.origin, `${url.origin}/`].includes(site))
    throw new Error('Set SITE_URL to the full https:// address of the site without a path.');
  if (!parseRetention(env['ENQUIRY_RETENTION_DAYS']))
    throw new Error('Set ENQUIRY_RETENTION_DAYS to the agreed number of days (at least 2).');
}
