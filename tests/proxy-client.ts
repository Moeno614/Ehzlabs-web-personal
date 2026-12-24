import assert from 'node:assert/strict';
import { request } from 'node:https';

// Both clients use the same host and TLS name. Only their network paths differ.
export async function exercise(host: string, port: number, ca: string) {
  const send = (headers: Record<string, string> = {}) => new Promise<number>((resolve, reject) => {
    const req = request({
      host, port, ca, servername: 'example.com', method: 'POST', path: '/enquiry',
      headers: {
        host: 'example.com', origin: 'https://example.com',
        'content-type': 'application/x-www-form-urlencoded', ...headers,
      },
    }, (response) => {
      response.resume();
      resolve(response.statusCode!);
    });
    req.setTimeout(5000, () => req.destroy(new Error('Proxy did not reply')));
    req.on('error', reject);
    req.end(new URLSearchParams({ email: 'test@example.com', message: 'Proxy test' }).toString());
  });

  const fakeHost = { 'X-Forwarded-Host': 'other.example' };
  const forwarded = { Forwarded: 'for=192.0.2.1;host=other.example;proto=http' };
  const fakeAddress = { 'X-Forwarded-For': '192.0.2.1' };
  const all = { ...fakeHost, ...fakeAddress, ...forwarded };
  assert.equal(await send({ ...all, origin: 'https://other.example' }), 403);
  for (const headers of [{}, fakeHost, forwarded, fakeAddress, all])
    assert.equal(await send(headers), 303, JSON.stringify(headers));
  for (const headers of [{}, fakeHost, { 'X-Forwarded-For': '192.0.2.2' },
    { Forwarded: 'for=192.0.2.3;host=example.com;proto=https' }, all])
    assert.equal(await send(headers), 429, JSON.stringify(headers));
}

// The second client runs inside the Compose network.
if (import.meta.main) await exercise('caddy', 443, process.argv[2]!);
