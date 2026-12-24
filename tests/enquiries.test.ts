import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { checkLaunchSettings, parseRetention } from '../src/lib/settings.ts';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { enquiryNotice } from '../src/components/enquiry-notice.ts';
import { createRateLimit, createStore, networkOf, receive, validate, type Values } from '../src/lib/enquiries.ts';

async function privateDir(t: TestContext) {
  const dir = await mkdtemp('node_modules/.enquiries-');
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

const good: Values = { email: 'ana@example.com', message: 'Hello' };
const request = (fields: Values & { about?: string; website?: string }) =>
  new Request('http://localhost/enquiry', { method: 'POST', body: new URLSearchParams({ ...fields }) });
const setup = () => {
  const saved: Values[] = [];
  return {
    saved,
    deps: {
      store: { add: async (values: Values) => void saved.push(values) },
      allow: createRateLimit(2),
      offerName: async (slug: string) => (slug === 'known' ? 'Known offer' : undefined),
    },
  };
};

test('checks the email address and the message', () => {
  assert.deepEqual(validate(good), {});
  assert.deepEqual(validate({ email: '', message: '' }), { email: 'missing', message: 'missing' });
  for (const email of ['ana', 'ana@example', 'a b@example.com', '@example.com', 'ana@example.'])
    assert.equal(validate({ ...good, email }).email, 'invalid', email);
  for (const email of ['ana@example.com?bcc=x%40y.z', 'ana\u202e@example.com', 'ana@exam\u0085ple.com', 'a@b.co,c@d.co', '"a"@b.co', 'ana@example.com&body=x'])
    assert.equal(validate({ ...good, email }).email, 'invalid', JSON.stringify(email));
  for (const email of ['ana.b+web@example.co.uk', 'jürgen@müller.de', "o'neil@example.com"]) assert.deepEqual(validate({ ...good, email }), {}, email);
  assert.equal(validate({ ...good, email: `${'a'.repeat(250)}@b.co` }).email, 'tooLong');
  assert.equal(validate({ ...good, message: 'x'.repeat(4001) }).message, 'tooLong');
});

test('stores a good message and names the offer it is about', async () => {
  const { saved, deps } = setup();
  assert.equal((await receive(request({ ...good, about: 'known' }), 'a', deps)).status, 303);
  assert.equal((await receive(request({ ...good, about: '<b>made up</b>' }), 'a', deps)).status, 303);
  assert.deepEqual(saved, [{ ...good, message: 'About: Known offer\n\nHello' }, good]);
});

test('rejects bad input, floods and a missing store without keeping anything', async () => {
  const { saved, deps } = setup();
  assert.equal((await receive(request({ email: 'x', message: '' }), 'a', deps)).status, 422);
  assert.equal((await receive(request(good), 'a', { ...deps, store: null })).status, 503);
  assert.equal((await receive(new Request('http://localhost/', { method: 'POST', body: '{}' }), 'a', deps)).status, 400);
  assert.equal(saved.length, 0);
  await receive(request(good), 'a', deps);
  await receive(request(good), 'a', deps);
  assert.equal((await receive(request(good), 'a', deps)).status, 429);
  assert.equal((await receive(request(good), 'b', deps)).status, 303);
  assert.equal(saved.length, 3);
});

test('keeps nothing when the hidden field is filled in, and says so', async () => {
  const { saved, deps } = setup();
  assert.equal((await receive(request({ ...good, website: 'http://spam.example' }), 'a', deps)).status, 400);
  assert.equal(saved.length, 0);
});

test('the autofill notice offers email only with a usable contact address', async () => {
  const { deps } = setup();
  const result = await receive(request({ ...good, website: 'example.com' }), 'a', deps);
  assert.equal(result.status, 400);
  assert.deepEqual(result.values, good);
  const retry = 'Your browser filled a hidden field. Turn off autofill for this form and try again';
  for (const address of ['', '[contact address]', '[help@example.com]', 'invalid@']) {
    assert.equal(enquiryNotice(result, 'en', address), `${retry}.`);
  }
  assert.equal(enquiryNotice(result, 'en', 'help@example.com'), `${retry}, or email us directly at help@example.com.`);
});

test('says so when a message could not be saved', async () => {
  const { deps } = setup();
  const store = { add: () => Promise.reject(Object.assign(new Error('disk'), { code: 'ENOSPC' })) };
  const outcome = await receive(request(good), 'a', { ...deps, store });
  assert.deepEqual(outcome, { status: 500, values: good, notice: 'failed' });
});

test('the limit forgets after ten minutes', () => {
  const allow = createRateLimit(1);
  assert.equal(allow('a', 0), true);
  assert.equal(allow('a', 599_999), false);
  assert.equal(allow('a', 600_000), true);
});

test('files hold three fields, are private, and go when their time is up', async (t) => {
  const dir = join(await privateDir(t), 'data');
  const store = createStore(dir, 30);
  await store.add(good, new Date('2026-01-01T09:00:00Z'));
  await Promise.all([1, 2, 3].map((n) => store.add({ ...good, message: `New ${n}\n{"x":1}` }, new Date('2026-01-02T23:59:00Z'))));
  await writeFile(join(dir, 'notes.txt'), 'Not an enquiry file');
  const lines = (await readFile(join(dir, '2026-01-02.expires-2026-02-01.jsonl'), 'utf8')).trim().split('\n').map((line) => JSON.parse(line) as object);
  assert.equal(lines.length, 3);
  assert.deepEqual(Object.keys(lines[0]!).sort(), ['email', 'message', 'receivedAt']);
  assert.equal((await stat(join(dir, '2026-01-02.expires-2026-02-01.jsonl'))).mode & 0o777, 0o600);
  assert.equal((await stat(dir)).mode & 0o777, 0o700);
  assert.equal(await store.purge(new Date('2026-01-30T22:59:00Z')), 0);
  assert.equal(await store.purge(new Date('2026-01-30T23:00:00Z')), 1);
  assert.deepEqual((await readdir(dir)).sort(), ['2026-01-02.expires-2026-02-01.jsonl', 'notes.txt']);
});

test('purging before the first message is not an error', async () => {
  assert.equal(await createStore(join('node_modules', 'enquiries-that-do-not-exist'), 30).purge(), 0);
});

test('counts a whole home network as one sender', () => {
  assert.equal(networkOf('203.0.113.9'), '203.0.113.9');
  assert.equal(networkOf('::ffff:203.0.113.9'), '203.0.113.9');
  assert.equal(networkOf('2001:db8::1:0'), networkOf('2001:0db8:0:0:ffff::2'));
  assert.notEqual(networkOf('2001:db8:0:1::1'), networkOf('2001:db8:0:2::1'));
  assert.equal(networkOf('::1'), '0:0:0:0');
});

test('a line break counts as one character, as it does in the browser', async () => {
  const { saved, deps } = setup();
  const message = `${'x'.repeat(3900)}${'\r\n'.repeat(99)}x`;
  assert.equal((await receive(request({ ...good, message }), 'a', deps)).status, 303);
  assert.equal(saved[0]!.message.length, 4000);
});

test('a line cut short does not spoil the messages after it', async (t) => {
  const dir = await privateDir(t);
  const store = createStore(dir, 30);
  const now = new Date('2026-01-02T10:00:00Z');
  await writeFile(join(dir, '2026-01-02.expires-2026-02-01.jsonl'), '{"email":"cut sho');
  await store.add(good, now);
  const lines = (await readFile(join(dir, '2026-01-02.expires-2026-02-01.jsonl'), 'utf8')).split('\n');
  assert.equal((JSON.parse(lines.at(-1)!) as Values).message, 'Hello');
  assert.equal(await store.purge(new Date('2026-06-01')), 1);
});

test('only an empty retention setting switches the form off', () => {
  assert.equal(parseRetention(undefined), null);
  assert.equal(parseRetention(''), null);
  assert.equal(parseRetention('2'), 2);
  for (const value of ['0', '1', ' ', '-3', '2.5', 'ten', 'Infinity', '2e2', '999999999'])
    assert.throws(() => parseRetention(value), /ENQUIRY_RETENTION_DAYS.*at least 2/, value);
});

test('manual launch requires the site address and the retention decision', () => {
  const valid = { SITE_URL: 'https://example.com', ENQUIRY_RETENTION_DAYS: '30' };
  assert.doesNotThrow(() => checkLaunchSettings(valid));
  for (const SITE_URL of ['', 'example.com', 'http://example.com', 'https://example.com/path', 'https://a@b.com'])
    assert.throws(() => checkLaunchSettings({ ...valid, SITE_URL }), /SITE_URL/);
  for (const ENQUIRY_RETENTION_DAYS of ['', '1', 'two'])
    assert.throws(() => checkLaunchSettings({ ...valid, ENQUIRY_RETENTION_DAYS }), /ENQUIRY_RETENTION_DAYS/);
});

test('a longer policy and a rollback respect each original expiry on the same day', async (t) => {
  const dir = await privateDir(t);
  const short = createStore(dir, 7);
  const long = createStore(dir, 30);
  const now = new Date('2026-01-01');
  await short.add(good, now);
  await long.add(good, now);
  assert.equal(await long.purge(new Date('2026-01-09')), 1);
  assert.deepEqual(await readdir(dir), ['2026-01-01.expires-2026-01-31.jsonl']);
  assert.equal(await short.purge(new Date('2026-01-09')), 0);
  assert.equal(await short.purge(new Date('2026-01-31')), 1);
});

test('a late enquiry survives the active day and unrelated names always survive', async (t) => {
  const dir = await privateDir(t);
  const store = createStore(dir, 2);
  const other = ['2026-01-01.jsonl', '2026-02-30.expires-2026-03-10.jsonl', '2026-01-01.expires-2026-02-30.jsonl',
    '2026-01-01.expires-2026-01-04.jsonl.bak', '2026-01-01.expires-2025-01-01.jsonl'];
  for (const name of other) await writeFile(join(dir, name), 'keep');
  await store.add(good, new Date('2026-01-01T23:29:30Z'));
  assert.equal(await store.purge(new Date('2026-01-01T23:30:00Z')), 0);
  assert.equal(await store.purge(new Date('2026-01-02T22:59:59Z')), 0);
  assert.equal(await store.purge(new Date('2026-01-02T23:00:00Z')), 1);
  assert.equal(await store.purge(new Date('2027-01-01')), 0);
  assert.deepEqual((await readdir(dir)).sort(), other.sort());
});
