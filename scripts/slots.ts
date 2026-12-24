// Lists every fact still written in [square brackets]: first what visitors can
// see in the built pages, then what waits in the source. Exits with an error
// while any is visible, so a launch script can stop on it.
import { globSync, readFileSync } from 'node:fs';

const slot = /\[[^\][\n]*[A-Za-z€][^\][\n]*\]/g;

console.log('Visible on built pages');
const places = new Map<string, string[]>();
for (const file of globSync('dist/client/**/*.html').sort()) {
  const path = `/${file.slice('dist/client/'.length).replace(/\/?index\.html$|\.html$/, '')}`;
  const text = readFileSync(file, 'utf8').replace(/<script[\s\S]*?<\/script>|<[^>]+>/g, '\n');
  for (const item of new Set(text.match(slot) ?? [])) places.set(item, [...(places.get(item) ?? []), path]);
}
for (const [item, paths] of places) {
  const more = paths.length > 2 ? ` and ${paths.length - 2} more` : '';
  console.log(`  ${item}: ${paths.slice(0, 2).join(', ')}${more}`);
}
const visible = places.size;

console.log('Waiting in content');
for (const file of globSync('src/content/**/*.{yaml,md}').sort()) {
  const found = readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((line) => [...line.matchAll(/"(\[[^\]]+\])"/g)].map((match) => match[1]));
  if (found.length > 0) console.log(`  ${file}: ${[...new Set(found)].join(' ')}`);
}

if (visible > 0) {
  console.log(`\nNot ready to launch: ${visible} missing facts are visible.`);
  process.exitCode = 1;
}
