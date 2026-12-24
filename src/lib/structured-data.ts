// Structured data repeats what a page shows. Items that still contain a
// [missing fact] are left out rather than published to search engines.
export type JsonLd = { '@type': string } & Record<string, unknown>;

const hasSlot = (value: unknown): boolean =>
  typeof value === 'string'
    ? /\[[^\]]+\]/.test(value)
    : typeof value === 'object' && value !== null && Object.values(value).some(hasSlot);

/** Escapes "<" so that no content can close the script element. */
export const toScript = (items: JsonLd[]): string =>
  JSON.stringify(items.filter((item) => !hasSlot(item)).map((item) => ({ '@context': 'https://schema.org', ...item })))
    .replaceAll('<', '\\u003c');

export const breadcrumbs = (site: URL, items: { name: string; path: string }[]): JsonLd => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(({ name, path }, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name,
    item: new URL(path, site).href,
  })),
});
