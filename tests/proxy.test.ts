import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { exercise } from './proxy-client.ts';

test('Caddy gives two real clients independent limits and ignores invented forwarding headers', async () => {
  const project = `proxy-${randomUUID()}`;
  // An empty published port asks Docker for a free high port on loopback.
  const env = {
    ...process.env, VERSION: project, SITE_HOST: 'example.com', SITE_LIVE: '', ENQUIRY_RETENTION_DAYS: '2',
    HTTP_PORT: '127.0.0.1:', HTTPS_PORT: '127.0.0.1:',
  };
  const input = JSON.stringify({ services: {
    caddy: { environment: { CADDY_LOCAL_CERTS: 'local_certs' } },
    site: { volumes: ['./tests/proxy-client.ts:/site/proxy-client.ts:ro'] },
  } });
  const compose = (...args: string[]) => execFileSync('docker', [
    'compose', '--env-file', '/dev/null', '-p', project, '-f', 'compose.yaml', '-f', '-', ...args,
  ], { env, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'], maxBuffer: 8_000_000 }).trim();

  const cleanup = () => {
    compose('down', '--volumes', '--timeout', '5');
    // Only the image built here. It does not exist when the build failed.
    spawnSync('docker', ['image', 'rm', `eurasian-horizon-site:${project}`], { stdio: 'ignore' });
  };
  const stop = () => {
    cleanup();
    process.exit(1);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    compose('build', 'site');
    compose('up', '--no-build', '--wait', '--wait-timeout', '90');
    const port = (target: string) => {
      const binding = compose('port', 'caddy', target);
      assert.match(binding, /^127\.0\.0\.1:\d+$/);
      const published = Number(binding.split(':')[1]);
      assert.ok(published > 1024);
      return published;
    };
    port('80');
    const https = port('443');
    // Trust only this project's temporary CA. Caddy may still be starting.
    const root = '/data/caddy/pki/authorities/local/root.crt';
    for (let i = 0; i < 30; i++) {
      if (compose('exec', '-T', 'caddy', 'sh', '-c', `if test -s ${root}; then echo ready; fi`)) break;
      await wait(500);
    }
    const ca = compose('exec', '-T', 'caddy', 'cat', root);
    assert.match(ca, /BEGIN CERTIFICATE/);
    await exercise('127.0.0.1', https, ca);
    compose('exec', '-T', 'site', 'node', '/site/proxy-client.ts', ca);
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    cleanup();
  }
});
