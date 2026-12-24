// Runs the built site: `node server/index.ts [folder]`, where folder is "dist"
// unless given. Adds the security headers and deletes old enquiries.
import type { Server } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startStorage } from './storage.ts';
import { securityHeaders } from './headers.ts';

const folder = resolve(process.argv[2] ?? 'dist', 'server');

await startStorage(folder, process.env);

process.env['ASTRO_NODE_AUTOSTART'] = 'disabled';
const entry = pathToFileURL(`${folder}/entry.mjs`).href;
const { startServer } = (await import(entry)) as { startServer: () => { server: { server: Server } } };
const server = startServer().server.server;

const headers = Object.entries(securityHeaders(process.env['SITE_URL']));
server.prependListener('request', (_request, response) => {
  for (const [name, value] of headers) response.setHeader(name, value);
});

// Finish answers that are under way, then stop.
for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 5000).unref();
  });
