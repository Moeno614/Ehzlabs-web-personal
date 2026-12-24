import { readFileSync } from 'node:fs';
import { purgeEnquiries, purgeEvery } from '../src/lib/enquiries.ts';

/** Use the build's promise for new messages. Old files keep their own expiry. */
export async function startStorage(folder: string, env: NodeJS.ProcessEnv) {
  const { retentionDays } = JSON.parse(readFileSync(`${folder}/retention.json`, 'utf8')) as { retentionDays: number | null };
  const dir = env['ENQUIRY_DIR'];
  if (retentionDays && !dir)
    throw new Error('This build has a working enquiry form. Set ENQUIRY_DIR to the folder that keeps the messages.');
  env['ENQUIRY_RETENTION_DAYS'] = String(retentionDays ?? '');
  if (!dir) return;

  const purge = () =>
    purgeEnquiries(dir).catch((error: NodeJS.ErrnoException) => console.error('Old enquiries not deleted:', error.code));
  await purge();
  return setInterval(purge, purgeEvery).unref();
}
