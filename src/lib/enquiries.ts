// Receives the enquiry form. Free of Astro imports so the unit tests can load it.
import { appendFile, mkdir, readdir, rm } from 'node:fs/promises';
import { isIPv6 } from 'node:net';
import { join } from 'node:path';

export interface Values {
  email: string;
  message: string;
}
export type Problem = 'missing' | 'invalid' | 'tooLong';
export type Problems = Partial<Record<keyof Values, Problem>>;

/** Everything that is stored. Nothing else about the visitor is written down. */
export interface Enquiry extends Values {
  receivedAt: string;
}

export const limits = { email: 254, message: 4000 };
/** A field people never see. Only automated senders fill it in. */
export const trapField = 'website';

/**
 * Refuses invisible and direction-changing characters, and those that add a second
 * recipient or a copy to a mail link. People read and answer these addresses by hand.
 */
const address = /^[^\s@,;:<>()[\]\\"?&%\p{C}]+@[^\s@,;:<>()[\]\\"?&%\p{C}]+\.[^\s@.,;:<>()[\]\\"?&%\p{C}]+$/u;

export function validate({ email, message }: Values): Problems {
  const problems: Problems = {};
  if (!email) problems.email = 'missing';
  else if (email.length > limits.email) problems.email = 'tooLong';
  else if (!address.test(email)) problems.email = 'invalid';
  if (!message) problems.message = 'missing';
  else if (message.length > limits.message) problems.message = 'tooLong';
  return problems;
}

export const rateWindowMinutes = 10;

/** One home connection has a whole block of IPv6 addresses, so count the block (its first 64 bits). */
export function networkOf(address: string): string {
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (v4) return v4;
  if (!isIPv6(address)) return address;
  const [head = '', tail] = address.toLowerCase().split('%')[0]!.split('::');
  const start = head.split(':').filter(Boolean);
  const end = (tail ?? '').split(':').filter(Boolean);
  const missing = tail === undefined ? 0 : 8 - start.length - end.length;
  const groups = [...start, ...Array<string>(Math.max(0, missing)).fill('0'), ...end];
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':');
}

/** Counts recent messages per network address. Held in memory only, for ten minutes. */
export function createRateLimit(max = 5, windowMs = rateWindowMinutes * 60_000) {
  const recent = new Map<string, number[]>();
  const forget = (now: number) => {
    for (const [key, times] of recent) {
      const fresh = times.filter((time) => now - time < windowMs);
      if (fresh.length > 0) recent.set(key, fresh);
      else recent.delete(key);
    }
  };
  return (address: string, now = Date.now()): boolean => {
    forget(now);
    const times = recent.get(address) ?? [];
    if (times.length >= max) return false;
    recent.set(address, [...times, now]);
    // Forget the address on time, even when no other message arrives.
    setTimeout(() => forget(Date.now()), windowMs + 1000).unref();
    return true;
  };
}

const day = 86_400_000;
/** The server purges every hour, so it deletes an hour early rather than late. */
export const purgeEvery = 3_600_000;

/** A change of policy can start a second file on the same UTC day. */
export function createStore(dir: string, retentionDays: number) {
  return {
    add: async ({ email, message }: Values, now = new Date()) => {
      const enquiry: Enquiry = { email, message, receivedAt: now.toISOString() };
      const received = enquiry.receivedAt.slice(0, 10);
      const expiry = new Date(Date.parse(received) + retentionDays * day).toISOString().slice(0, 10);
      const file = join(dir, `${received}.expires-${expiry}.jsonl`);
      await mkdir(dir, { recursive: true, mode: 0o700 });
      // A leading newline isolates a previous write cut short by a full disk.
      await appendFile(file, `\n${JSON.stringify(enquiry)}`, { mode: 0o600 });
    },
    purge: (now?: Date) => purgeEnquiries(dir, now),
  };
}

const validDay = (date: string) =>
  Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;

/** The promise on the day of receipt still applies when the form is off. */
export async function purgeEnquiries(dir: string, now = new Date()): Promise<number> {
  const files = await readdir(dir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const today = now.toISOString().slice(0, 10);
  const old = files.filter((file) => {
    if (!file.isFile()) return false;
    const [, received, expiry] = /^(\d{4}-\d{2}-\d{2})\.expires-(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(file.name) ?? [];
    if (!received || !expiry || received >= today || !validDay(received) || !validDay(expiry)) return false;
    const end = Date.parse(expiry);
    return end >= Date.parse(received) + 2 * day && end - purgeEvery <= now.getTime();
  });
  await Promise.all(old.map(({ name }) => rm(join(dir, name), { force: true })));
  return old.length;
}

export type Outcome =
  | { status: 303 }
  | { status: 422; values: Values; problems: Problems }
  | { status: 400 | 429 | 500 | 503; values: Values; notice: 'unreadable' | 'trapped' | 'tooMany' | 'failed' | 'notConnected' };

interface Dependencies {
  store: Pick<ReturnType<typeof createStore>, 'add'> | null;
  allow: ReturnType<typeof createRateLimit>;
  /** Turns the slug in the hidden "about" field into an offer name, or undefined if there is none. */
  offerName: (slug: string) => Promise<string | undefined>;
}

export async function receive(request: Request, sender: string, deps: Dependencies): Promise<Outcome> {
  const empty: Values = { email: '', message: '' };
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return { status: 400, values: empty, notice: 'unreadable' };
  }
  const read = (name: string) => {
    const value = form.get(name);
    // Browsers send two characters for each line break, and count one.
    return typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : '';
  };
  const values: Values = { email: read('email'), message: read('message') };

  // Say so: a real visitor's browser may have filled the hidden field in.
  if (read(trapField)) return { status: 400, values, notice: 'trapped' };
  if (!deps.store) return { status: 503, values, notice: 'notConnected' };

  const problems = validate(values);
  if (Object.keys(problems).length > 0) return { status: 422, values, problems };
  if (!deps.allow(networkOf(sender))) return { status: 429, values, notice: 'tooMany' };

  const about = await deps.offerName(read('about'));
  try {
    await deps.store.add({
      email: values.email,
      message: about ? `About: ${about}\n\n${values.message}` : values.message,
    });
  } catch (error) {
    // The code says what went wrong without copying the message into a log.
    console.error('Enquiry not stored:', (error as NodeJS.ErrnoException).code ?? 'unknown');
    return { status: 500, values, notice: 'failed' };
  }
  return { status: 303 };
}
