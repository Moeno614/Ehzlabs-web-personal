import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkOffers } from '../src/integrations/live-offers.ts';
import { ruleAges } from '../src/content/regulations.ts';
import { insightSchema, offerSchema, projectSchema, proofSchema, ruleSchema } from '../src/content/schemas.ts';
import { checkArticle } from '../src/lib/article-html.ts';
import { canBuy, confirmedDeadline, mayPublish, offerPath } from '../src/lib/rules.ts';

const step = { text: 'A', deliverable: 'a' };
const ownFields: Record<string, object> = {
  product: { does: ['One thing'] },
  service: { steps: { frame: step, prove: step, build: step, handOver: step } },
  research: {},
};
const offer = (changes: Record<string, unknown> = {}) => ({
  ...ownFields[String(changes['type'] ?? 'product')],
  slug: 'sample',
  name: 'Sample',
  type: 'product',
  capabilities: ['ai'],
  summary: 'Does one thing.',
  doesNot: ['Do another thing'],
  reviewedOn: '2026-12-24',
  reviewedBy: '[Reviewer]',
  ...changes,
});
const accepts = (changes: Record<string, unknown>) => offerSchema.safeParse(offer(changes)).success;

test('readiness follows from the type, so one field moves an offer', () => {
  assert.equal(offerSchema.parse(offer()).readiness, 'available');
  assert.equal(offerSchema.parse(offer({ type: 'service' })).readiness, 'built-with-you');
  assert.equal(offerSchema.parse(offer({ type: 'research' })).readiness, 'in-research');
});

test('research can never be available, priced or bought', () => {
  assert.equal(accepts({ type: 'research' }), true);
  assert.equal(accepts({ type: 'research', readiness: 'available' }), false);
  assert.equal(accepts({ type: 'research', priceFrom: '€10' }), false);
  assert.equal(accepts({ type: 'research', summary: 'Available to all.' }), false);
  assert.equal(canBuy({ type: 'research', readiness: 'in-research' }), false);
});

test('only an available product can be bought', () => {
  assert.equal(canBuy({ type: 'product', readiness: 'available' }), true);
  assert.equal(canBuy({ type: 'product', readiness: 'planned' }), false);
  assert.equal(canBuy({ type: 'service', readiness: 'built-with-you' }), false);
});

test('claims of certification need evidence', () => {
  assert.equal(accepts({ summary: 'Certified records.' }), false);
  assert.equal(accepts({ summary: 'Compliant with everything.' }), false);
  assert.equal(accepts({ summary: 'Certified records.', evidence: 'https://example.com/a.pdf' }), true);
});

test('invalid offers are rejected', () => {
  assert.equal(accepts({ summary: 'x'.repeat(140) }), true);
  assert.equal(accepts({ summary: 'x'.repeat(141) }), false);
  assert.equal(accepts({ doesNot: [] }), false);
  assert.equal(accepts({ capabilities: ['magic'] }), false);
  assert.equal(accepts({ reviewedOn: 'soon' }), false);
  assert.equal(accepts({ reviewedOn: '[Date]' }), true);
  assert.equal(offerSchema.parse(offer({ reviewedOn: new Date('2026-12-24') })).reviewedOn, '2026-12-24');
  assert.equal(accepts({ unknownField: 1 }), false);
  assert.equal(accepts({ type: 'service', summary: 'A platform.' }), false);
});

test('proof needs an explicit true to be published', () => {
  const proof = { offer: 'sample', customer: 'A', result: 'B', method: 'C', date: '2026-12-24' };
  assert.equal(proofSchema.safeParse(proof).success, false);
  assert.equal(proofSchema.safeParse({ ...proof, permissionToPublish: 'yes' }).success, false);
  assert.equal(mayPublish(proofSchema.parse({ ...proof, permissionToPublish: false })), false);
  assert.equal(mayPublish(proofSchema.parse({ ...proof, permissionToPublish: true })), true);
});

test('project needs a question and an offer', () => {
  const project = { slug: 'p', offer: 'sample', question: 'Why?', method: 'How.', didNotWork: [], dates: { start: '[start]', end: '[end]' }, partners: [], outputs: [] };
  assert.equal(projectSchema.safeParse(project).success, true);
  assert.equal(projectSchema.safeParse({ ...project, question: '' }).success, false);
  const euFunding = { statement: 'funded', disclaimer: 'Text' };
  assert.equal(projectSchema.safeParse({ ...project, euFunding }).success, false);
  const funded = { ...project, funder: 'Test funder', euFunding, grantNumber: '1' };
  assert.equal(projectSchema.safeParse(funded).success, true);
  assert.equal(projectSchema.safeParse({ ...project, euFunding, grantNumber: '1' }).success, false);
  assert.equal(projectSchema.safeParse({ ...project, grantNumber: '1' }).success, false);
  assert.equal(projectSchema.safeParse({ ...project, noOutsideFunding: true }).success, true);
  assert.equal(projectSchema.safeParse({ ...project, fundingNote: 'Test note' }).success, true);
  for (const fields of [funded, { funder: 'Test' }, { grantNumber: '1' }, { fundingNote: 'Test' }, { euFunding }])
    assert.equal(projectSchema.safeParse({ ...project, ...fields, noOutsideFunding: true }).success, false);
});

test('rules need an official source, and an exact date unless planned', () => {
  const rule = { rule: 'A', date: '2027-02-18', sourceUrl: 'https://digital-strategy.ec.europa.eu/x', sourceName: 'B', checkedOn: '2026-12-24', published: true, offers: [] };
  const accepted = (changes: object) => ruleSchema.safeParse({ ...rule, ...changes }).success;
  assert.equal(accepted({}), true);
  assert.equal(accepted({ sourceUrl: 'https://example.com/europa.eu' }), false);
  assert.equal(accepted({ sourceUrl: 'https://fakeeuropa.eu/' }), false);
  assert.equal(accepted({ date: 'Q3 to Q4 2027' }), false);
  assert.equal(accepted({ date: 'Q3 to Q4 2027', planned: true }), true);
  assert.equal(accepted({ date: 'soon', planned: true }), false);
  assert.equal(accepted({ date: '2028-02-29' }), true);
  for (const date of ['2027-02-29', '2027-02-30', '2027-13-31', '2027-00-01', 'Q5 2027'])
    assert.equal(accepted({ date, planned: true }), false, date);
  for (const date of ['Q3 2027', '2028']) {
    assert.equal(accepted({ date }), false);
    assert.equal(accepted({ date, planned: true }), true);
  }
});

test('each offer has an address', () => {
  assert.equal(offerPath({ type: 'product', slug: 'a' }), '/products/a');
  assert.equal(offerPath({ type: 'service', slug: 'a' }), '/services/a');
  assert.equal(offerPath({ type: 'research', slug: 'a' }), '/research#a');
});

test('links in content must be real https addresses', () => {
  const project = { slug: 'p', offer: 'sample', question: 'Why?', method: 'How.', didNotWork: [], dates: { start: '[start]', end: '[end]' }, partners: [] };
  const withUrl = (url: string) => projectSchema.safeParse({ ...project, outputs: [{ title: 'Paper', url }] }).success;
  assert.equal(withUrl('https://doi.org/10.1000/1'), true);
  for (const url of ['javascript:alert(1)', 'http://example.com', 'data:text/html,x', '//example.com']) assert.equal(withUrl(url), false, url);
  const rule = { rule: 'A', date: '2027-02-18', sourceName: 'B', checkedOn: '2026-12-24', published: true, offers: [] };
  assert.equal(ruleSchema.safeParse({ ...rule, sourceUrl: 'javascript://europa.eu/%0aalert(1)' }).success, false);
});

test('articles cannot carry code or load anything from outside', () => {
  const good = '<h2 id="a">A</h2><p>Is 1 &lt; 2? <a href="https://example.com">Link</a> <a href="/trust">b</a> <img src="/a.png" alt="A > B"></p><pre><code class="language-ts">x</code></pre>';
  assert.doesNotThrow(() => checkArticle(good, 'good'));
  for (const bad of [
    '<script>alert(1)</script>', '<SCRIPT src=x>', '<p onclick="x()">a</p>', '<img src="/a.png" onerror=x>', '<img src=/a.png onerror=x',
    '<a href="javascript:alert(1)">a</a>', '<a href=" javascript:alert(1)">a</a>', '<a href="http://example.com">a</a>', '<a href="//evil.example">a</a>',
    '<img src="https://evil.example/a.png">', '<img/src="//evil.example/a.png">', '<iframe src="/x"></iframe>', '<p style="color:red">a</p>', '<svg><a/></svg>', '<style>p{}</style>',
  ]) assert.throws(() => checkArticle(bad, 'bad'), /Article "bad"/, bad);
});

test('live builds list every missing offer field, even when no page shows it', () => {
  const live = { SITE_LIVE: 'true' };
  const entries = {
    product: offer({ reviewedBy: 'Test reviewer', priceFrom: 'Test price' }),
    other: offer({ reviewedOn: '[Date]', version: '[Version]', priceFrom: 'From [price]' }),
    service: offer({ type: 'service', reviewedOn: '2027-02-29' }),
    research: offer({ type: 'research', reviewedOn: undefined, reviewedBy: ' ' }),
  };
  assert.throws(() => checkOffers(live, entries),
    /product: version\nother: reviewedOn, reviewedBy, version, priceFrom\nservice: reviewedOn, reviewedBy\nresearch: reviewedOn, reviewedBy/);
  assert.doesNotThrow(() => checkOffers({}, entries));
  assert.doesNotThrow(() => checkOffers({ ...live, FIXTURES: 'true' }, entries));
  assert.doesNotThrow(() => checkOffers(live, {
    planned: offer({ readiness: 'planned', reviewedBy: 'Test reviewer' }),
    complete: { ...entries.product, version: 'Test version' },
  }));
});

test('evidence covers displayed offer fields including list items and step details', () => {
  const claim = 'Compliant \n\t‑ with requirements';
  for (const change of [
    { summary: 'Compliant  with requirements' }, { shortName: 'Certified' }, { does: [claim] },
    { hosting: claim }, { version: claim }, { interfaces: claim }, { priceFrom: claim }, { reviewedBy: claim },
    { type: 'service', length: claim }, { type: 'service', team: claim },
    ...[{ text: claim }, { deliverable: 'Certified' }].map((detail) => ({
      type: 'service', steps: { frame: step, prove: { ...step, ...detail }, build: step, handOver: step },
    })),
  ]) {
    assert.equal(accepts(change), false, JSON.stringify(change));
    assert.equal(accepts({ ...change, evidence: 'https://example.com/report' }), true);
  }
  assert.equal(accepts({ doesNot: ['Provide certified records'] }), true);
  assert.equal(accepts({ type: 'research', summary: 'Customer  ready' }), false);
  assert.equal(accepts({ type: 'service', hosting: 'A platform' }), false);
});

const regulation = {
  rule: 'A', date: '2027-02-18', sourceName: 'B', sourceUrl: 'https://europa.eu/x',
  checkedOn: '2026-12-24', published: true, offers: [],
};

test('entries without evidence cannot claim certification, including rendered article text', () => {
  const claim = 'Compliant-with requirements';
  const project = { slug: 'p', offer: 'sample', question: 'Why?', method: 'How.', didNotWork: [], dates: { start: '[start]', end: '[end]' }, partners: [], outputs: [] };
  for (const change of [{ outputs: [{ title: claim }] }, { partners: [{ name: 'Test', role: claim }] }, { fundingNote: claim }])
    assert.equal(projectSchema.safeParse({ ...project, ...change }).success, false);
  const proof = { offer: 'sample', customer: 'A', result: 'B', method: 'C', date: '2026-12-24', permissionToPublish: true };
  assert.equal(proofSchema.safeParse({ ...proof, result: claim }).success, false);
  assert.equal(ruleSchema.safeParse({ ...regulation, rule: claim }).success, false);
  assert.equal(ruleSchema.safeParse({ ...regulation, sourceName: claim }).success, false);
  assert.equal(ruleSchema.safeParse({ ...regulation, rule: 'The rule says “certified copies”.' }).success, true);
  assert.equal(insightSchema.safeParse({ title: claim, author: 'A', publishedOn: proof.date, updatedOn: proof.date }).success, false);
  for (const html of ['<p>Compliant&nbsp;<em>with</em> it</p>', '<p>Cert<strong>ified</strong></p>', '<img src="/a" alt="certified">'])
    assert.throws(() => checkArticle(html, 'test'), /evidence/);
  assert.doesNotThrow(() => checkArticle('<a href="https://example.com/certified">Report</a>', 'test'));
});

test('each regulation keeps its own checked date regardless of YAML order and quoting', () => {
  const source = `first:
  checkedOn: '2020-01-01'
  rule: First
  date: 2027-02-18
  sourceName: Example
  sourceUrl: https://europa.eu/x
  published: false
  offers: []
second:
  rule: Second
  date: 2028-02-29
  sourceName: Example
  sourceUrl: https://europa.eu/y
  published: true
  offers: []
  checkedOn: "2020-04-10"`;
  assert.deepEqual(ruleAges(source, Date.parse('2020-04-11')), [
    { rule: 'First', age: 101, stale: true }, { rule: 'Second', age: 1, stale: false },
  ]);
  assert.throws(() => ruleAges(source.replace("'2020-01-01'", 'unreadable')), /checkedOn/);
  assert.throws(() => ruleAges(source.replace('2027-02-18', '2027-02-29')), /date/);
  assert.throws(() => ruleAges(source.replace("checkedOn: '2020-01-01'", '')), /checkedOn/);
  assert.ok(ruleAges(readFileSync('src/data/rules.yaml', 'utf8')).length > 0);
});

test('only a published, confirmed day supplies the homepage deadline and source', () => {
  assert.equal(confirmedDeadline(ruleSchema.parse(regulation))?.date, regulation.date);
  assert.equal(confirmedDeadline(ruleSchema.parse({ ...regulation, published: false })), undefined);
  for (const date of ['Q3 to Q4 2027', '2028', regulation.date])
    assert.equal(confirmedDeadline(ruleSchema.parse({ ...regulation, date, planned: true })), undefined);
});
