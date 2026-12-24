import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { parseRules } from './content/regulations.ts';
import { insightSchema, offerSchema, projectSchema, proofSchema, ruleSchema } from './content/schemas.ts';

const root = process.env['FIXTURES'] === 'true' ? './tests/fixtures' : './src/content';
const yaml = (folder: string) => glob({ base: `${root}/${folder}`, pattern: '*.yaml' });

export const collections = {
  offers: defineCollection({ loader: yaml('offers'), schema: offerSchema }),
  projects: defineCollection({ loader: yaml('projects'), schema: projectSchema }),
  proofs: defineCollection({ loader: yaml('proofs'), schema: proofSchema }),
  insights: defineCollection({
    loader: glob({ base: `${root}/insights`, pattern: '*.md' }),
    schema: insightSchema,
  }),
  rules: defineCollection({ loader: file('src/data/rules.yaml', { parser: parseRules }), schema: ruleSchema }),
};
