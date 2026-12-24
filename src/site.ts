import { parseRetention } from './lib/settings.ts';

// Company facts. Square brackets mark facts that are still missing.
// None of them may reach the live site: run `npm run slots` to list them.
const env = process.env;

export const site = {
  name: 'Eurasian Horizon',
  legalName: '[Legal name, country]',
  registrationNumber: '[Registration number]',
  address: '[Postal address]',
  representative: '[Legal representative]',
  contactEmail: '[contact address]',
  securityEmail: '[security address]',
  founded: '[Year founded]',
  teamSize: '[Team size]',
  locations: '[Locations]',
  responseTime: '[response time]',
  hostingRegion: '[Hosting region and provider]',
  /** While true, search engines are told not to index the site. Set SITE_LIVE=true for the launch build. */
  draft: env['SITE_LIVE'] !== 'true',
};

/**
 * Days an enquiry is kept, or null while nobody has decided. Set when the site
 * is built: it switches the form on and is stated on the pages. The server takes
 * the number from the build, so it cannot keep messages longer than promised.
 */
export const retentionDays = parseRetention(env['ENQUIRY_RETENTION_DAYS']);
export const retention = retentionDays ? `${retentionDays} days` : '[retention period]';

/** Folder that receives enquiries. Set when the server runs. */
export const enquiryDir = env['ENQUIRY_DIR'];
