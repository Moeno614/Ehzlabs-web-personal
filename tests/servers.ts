// Shared servers for the draft and fixtures. Passport and flood tests start their own.
export const enquiryDir = 'node_modules/.enquiries-test';

const server = (dir: string, port: number, env: Record<string, string> = {}) => ({
  dir,
  url: `http://localhost:${port}`,
  env: { HOST: 'localhost', PORT: String(port), ...env },
});
export const site = server('dist', 4329, { ENQUIRY_DIR: '', SITE_URL: '' });
export const fixtures = server('dist-fixtures', 4328, {
  SITE_URL: 'https://example.com',
  ENQUIRY_DIR: enquiryDir,
});
