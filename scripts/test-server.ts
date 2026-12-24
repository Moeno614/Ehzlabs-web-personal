import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createInterface } from 'node:readline';

export const passport = { dir: 'dist-passport', port: 4327 };

/** A fresh counter and private store for each run. Never use an operator's directory. */
export async function testServer({ dir, port }: typeof passport) {
  const folder = mkdtempSync('node_modules/.enquiries-');
  const server = spawn(process.execPath, ['server/index.ts', dir], {
    env: { ...process.env, HOST: 'localhost', PORT: String(port), SITE_URL: 'https://example.com', ENQUIRY_DIR: folder },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const closed = once(server, 'close');
  const close = async () => {
    server.kill();
    await closed;
    rmSync(folder, { recursive: true, force: true });
  };
  // Wait for this child. A different process may already own the port.
  const timeout = setTimeout(() => server.kill(), 10_000);
  try {
    for await (const line of createInterface({ input: server.stdout })) {
      if (line.includes('Server listening on')) return { url: `http://localhost:${port}`, close };
    }
    throw new Error(`Could not start ${dir}. Run npm run build:tests first.`);
  } catch (error) {
    await close();
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
