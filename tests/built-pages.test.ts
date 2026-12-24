// Reads the built files of all three builds. No browser needed.
import assert from 'node:assert/strict';
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { startStorage } from '../server/storage.ts';
import { passport } from '../scripts/test-server.ts';

for (const dir of ['dist', 'dist-fixtures', passport.dir]) {
  const root = `${dir}/client`;
  const pages = new Map(
    globSync('**/*.html', { cwd: root }).map((file) => [
      `/${file.replace(/\/?index\.html$|\.html$/, '')}`,
      readFileSync(`${root}/${file}`, 'utf8'),
    ]),
  );
  const all = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1]!);

  test(`${dir}: both header actions use the local form when present and the footer always offers Contact`, () => {
    for (const [path, html] of pages) {
      const local = html.includes('action="/enquiry"');
      const href = local ? '#contact' : '/contact';
      assert.deepEqual(all(html, /<a [^>]*href="([^"]+)"[^>]*>Talk to an engineer<\/a>/g), [href, href], path);
      assert.match(html, /<footer [^>]*>.*<a href="\/contact"[^>]*>Contact<\/a>/s, path);
    }
  });

  test(`${dir}: email is required with an email keyboard and no native format check`, () => {
    for (const [path, html] of pages) {
      if (!html.includes('action="/enquiry"')) continue;
      const input = /<input [^>]*name="email"[^>]*>/.exec(html)?.[0];
      assert.ok(input, path);
      for (const attribute of ['type="text"', 'inputmode="email"', 'autocomplete="email"', 'autocapitalize="off"',
        'spellcheck="false"', 'required', 'maxlength="254"']) assert.ok(input.includes(attribute), path);
      assert.doesNotMatch(html, /<form [^>]*novalidate/i, path);
    }
  });

  test(`${dir}: English is the document language with no single-language menu`, () => {
    for (const [path, html] of pages) {
      assert.match(html, /<html lang="en"/, path);
      assert.doesNotMatch(html, /class="languages"|class="menu-language"|>English<|>Language</, path);
    }
  });

  test(`${dir}: the introduction and description explain EU passports, twins and data protection`, () => {
    const home = pages.get('/')!;
    const intro = 'We build digital product passports for EU product requirements and digital twins for equipment and sites. Our engineers help protect the data behind both.';
    assert.ok(home.includes(`>${intro}</p>`));
    assert.match(home, /name="description" content="[^"]*product passports for EU product requirements[^"]*digital twins for equipment and sites[^"]*protect the data behind both/);
  });

  test(`${dir}: every passport view starts with the product and both access decisions`, () => {
    const home = pages.get('/')!;
    const views = all(home, /<dl data-view="[^"]+"[^>]*>(.*?)<\/dl>/gs);
    assert.equal(views.length, 3);
    for (const view of views) {
      assert.deepEqual(all(view, /<dt[^>]*>([^<]+)<\/dt>/g),
        ['Product', 'State of health', 'Test reports', 'Maker', 'Chemistry', 'Carbon footprint']);
    }
    assert.match(views[0]!, /Visible to repairers and authorities.*Only visible to authorities/s);
    assert.doesNotMatch(views[0]!, /93%|Sample test report/);
    assert.match(views[1]!, /93%.*Only visible to authorities/s);
    assert.doesNotMatch(views[1]!, /Sample test report/);
    assert.match(views[2]!, /93%.*Sample test report/s);
  });

  test(`${dir}: the sample leads back to the passport product`, () => {
    const sample = /<section id="sample-passport"[^>]*>(.*?)<\/section>/s.exec(pages.get('/')!)![1]!;
    assert.deepEqual(all(sample, /<a href="([^"]+)"[^>]*>Explore digital product passports<\/a>/g),
      ['/products/product-passports']);
    assert.doesNotMatch(sample, /href="#sample-passport"/);
  });

  test(`${dir}: all filtered portfolios have a single reset beside the count`, () => {
    for (const [path, html] of pages) {
      if (!path.startsWith('/portfolio')) continue;
      assert.match(html, />All stages<\/a>/, path);
      const filtered = path !== '/portfolio';
      assert.equal(all(html, />(Show everything)<\/a>/g).length, filtered ? 1 : 0, path);
      if (filtered) assert.match(html, /class="count"[^>]*>[^<]*<a href="\/portfolio"[^>]*>Show everything<\/a>/, path);
    }
  });

  test(`${dir}: every internal link and anchor leads somewhere`, () => {
    assert.ok(pages.size > 40);
    const broken: string[] = [];
    for (const [path, html] of pages) {
      for (const href of new Set(all(html, /<a [^>]*href="([^"]+)"/g))) {
        if (/^https?:/.test(href)) continue;
        const [target, anchor] = href.split('#');
        const page = pages.get(target || path);
        if (!page || (anchor && !page.includes(`id="${anchor}"`))) broken.push(`${path} -> ${href}`);
      }
    }
    assert.deepEqual(broken, []);
  });

  test(`${dir}: every page has one h1, its own title, a description and unique ids`, () => {
    const titles = new Map<string, string>();
    for (const [path, html] of pages) {
      assert.equal(all(html, /<(h1)[ >]/g).length, 1, path);
      const title = all(html, /<title>([^<]+)</g)[0]!;
      assert.ok(!titles.has(title), `${path} and ${titles.get(title)} share "${title}"`);
      titles.set(title, path);
      assert.ok(all(html, /name="description" content="([^"]{10,})"/g).length === 1, `${path} description`);
      const ids = all(html, / id="([^"]+)"/g);
      assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], path);
    }
  });

  test(`${dir}: no inline code or outside files`, () => {
    for (const [path, html] of pages) {
      assert.doesNotMatch(html, /<style|<script(?![^>]*(src=|application\/ld\+json))| style="| on[a-z]+="/, path);
      assert.doesNotMatch(html, /<(script|link rel="stylesheet"|img|iframe)[^>]*(src|href)="(https?:)?\/\//, path);
    }
  });
}

const fixture = (path: string) => readFileSync(`dist-fixtures/client/${path}/index.html`, 'utf8');

test('the draft site is hidden from search engines and has no sitemap', () => {
  assert.match(readFileSync('dist/client/index.html', 'utf8'), /content="noindex"/);
  assert.equal(existsSync('dist/client/sitemap.xml'), false);
});

test('a live site has canonical addresses, a sitemap and valid structured data', () => {
  const sitemap = readFileSync('dist-fixtures/client/sitemap.xml', 'utf8');
  assert.match(sitemap, /<loc>https:\/\/example\.com\/<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/example\.com\/products\/product-passports<\/loc>/);
  assert.doesNotMatch(sitemap, /contact\/sent|404|portfolio\//);
  assert.match(readFileSync('dist-fixtures/client/robots.txt', 'utf8'), /Sitemap: https:\/\/example\.com\/sitemap\.xml/);
  assert.match(fixture('portfolio/available'), /rel="canonical" href="https:\/\/example\.com\/portfolio"/);

  const types = (path: string) => {
    const json = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(fixture(path))![1]!;
    return (JSON.parse(json) as { '@type': string }[]).map((item) => item['@type']);
  };
  assert.deepEqual(types('products/product-passports'), ['Product', 'BreadcrumbList']);
  assert.deepEqual(types('services/bare-service'), ['Service', 'BreadcrumbList']);
  assert.deepEqual(types('insights/test-article'), ['Article', 'BreadcrumbList']);
  assert.deepEqual(types('.'), ['Organization']);
});

test('proof shows only with permission', () => {
  assert.match(fixture('products/product-passports'), /Customer with permission true/);
  for (const file of globSync('dist-fixtures/client/**/*.html'))
    assert.doesNotMatch(readFileSync(file, 'utf8'), /Customer with permission false/);
});

test('the EU emblem shows only on the EU-funded project', () => {
  const withEmblem = globSync('dist-fixtures/client/**/*.html').filter((file) =>
    readFileSync(file, 'utf8').includes('Flag of the European Union'));
  assert.deepEqual(withEmblem, ['dist-fixtures/client/research/eu/index.html']);
  assert.match(fixture('research/eu'), /Co-funded by the European Union[\s\S]*Test disclaimer[\s\S]*000000000/);
});

test('planned products are never offered as available', () => {
  const html = fixture('products/later');
  assert.match(html, /Product, planned/);
  assert.doesNotMatch(html, /Ask for a demo|available now/i);
  assert.doesNotMatch(readFileSync('dist-fixtures/client/index.html', 'utf8'), /Later product/);
});

test('missing facts and empty lists have their own text', () => {
  assert.match(fixture('services/bare-service'), /\[Price from: to be confirmed\]/);
  assert.match(fixture('research'), /No project on this topic is published yet/);
  assert.match(fixture('research/bare'), /No outputs yet[\s\S]*Nothing to report yet[\s\S]*no outside funding/);
  assert.match(fixture('portfolio/in-research/dpp'), /href="\/portfolio"[^>]*>Show everything<\/a>[\s\S]*Nothing matches both filters/);
  assert.match(readFileSync('dist/client/insights/index.html', 'utf8'), /No articles are published yet/);
});

test('unknown project funding stays a visible question', () => {
  assert.match(fixture('research/unknown'), /\[Funding\]/);
  assert.doesNotMatch(fixture('research/unknown'), /no outside funding/);
  assert.doesNotMatch(fixture('research/bare'), /\[Funding\]/);
  assert.doesNotMatch(fixture('research/eu'), /no outside funding|\[Funding\]/);
});

test('the passport build uses the real homepage with its QR code and enabled form', () => {
  const html = readFileSync(`${passport.dir}/client/index.html`, 'utf8');
  assert.match(html, /rel="canonical" href="https:\/\/example.com\/"/);
  assert.match(html, /shape-rendering="crispEdges"/);
  assert.doesNotMatch(html, /Passport test product|this form does not send yet/);
  assert.match(html, /Decentralised traceability/);
  assert.deepEqual(JSON.parse(readFileSync(`${passport.dir}/server/retention.json`, 'utf8')), { retentionDays: 30 });
});

test('the disabled build still purges expired enquiries at startup', async () => {
  const name = '2020-01-01.expires-2020-01-08.jsonl';
  const folder = mkdtempSync('node_modules/.disabled-');
  const env = { ENQUIRY_DIR: folder, ENQUIRY_RETENTION_DAYS: '30' };
  writeFileSync(`${folder}/${name}`, 'old');
  const timer = await startStorage('dist/server', env);
  try {
    assert.equal(env.ENQUIRY_RETENTION_DAYS, '');
    assert.equal(existsSync(`${folder}/${name}`), false);
    assert.ok(timer);
    await assert.rejects(startStorage(`${passport.dir}/server`, {}), /ENQUIRY_DIR/);
  } finally {
    clearInterval(timer);
    rmSync(folder, { recursive: true, force: true });
  }
});
