import { z } from 'astro/zod';
import { parse } from 'yaml';
import { ruleSchema } from './schemas.ts';

const records = z.record(z.string(), ruleSchema).refine((rows) => Object.keys(rows).length > 0, 'No rules found');

/** Keep dates as written. A YAML timestamp can roll an invalid day into the next month. */
export function parseRules(source: string) {
  return records.parse(parse(source));
}

export function ruleAges(source: string, now = Date.now()) {
  return Object.values(parseRules(source)).map(({ rule, checkedOn }) => {
    const age = Math.floor((now - Date.parse(checkedOn)) / 86_400_000);
    return { rule, age, stale: age > 90 };
  });
}
