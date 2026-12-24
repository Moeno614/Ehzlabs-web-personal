import { getCollection } from 'astro:content';
import type { Offer, OfferType, Project, Proof, Rule } from '../content/schemas.ts';
import { confirmedDeadline, mayPublish } from './rules.ts';
import { checkArticle } from './article-html.ts';

const nearToFar: OfferType[] = ['product', 'service', 'research'];
const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order;
const byReadiness = (a: Offer, b: Offer) =>
  nearToFar.indexOf(a.type) - nearToFar.indexOf(b.type) || byOrder(a, b);

/** Sorted by how close each offer is to use. */
export async function getOffers(type?: OfferType): Promise<Offer[]> {
  const offers = (await getCollection('offers')).map((entry) => entry.data);
  return offers.filter((offer) => !type || offer.type === type).sort(byReadiness);
}

/** The offers of one type, with that type's own fields. */
export async function getOffersOf<T extends OfferType>(type: T) {
  return (await getOffers(type)) as Extract<Offer, { type: T }>[];
}

/** Fails the build when a page links to an offer that does not exist. */
export async function getOffer(slug: string): Promise<Offer> {
  const offer = (await getOffers()).find((candidate) => candidate.slug === slug);
  if (!offer) throw new Error(`No offer has the slug "${slug}". Check src/content/offers.`);
  return offer;
}

export async function getProjects(): Promise<Project[]> {
  const projects = (await getCollection('projects')).map((entry) => entry.data).sort(byOrder);
  for (const project of projects) {
    const offer = await getOffer(project.offer);
    if (offer.type !== 'research')
      throw new Error(`Project "${project.slug}" points to "${offer.slug}", which is not research.`);
  }
  return projects;
}

/** The only way pages should read proof: entries without permission never leave this function. */
export async function getProofs(offerSlug: string): Promise<Proof[]> {
  const proofs = (await getCollection('proofs')).map((entry) => entry.data);
  return proofs.filter((proof) => proof.offer === offerSlug && mayPublish(proof));
}

/** Dated rules, earliest first. Unverified rules (published: false) never leave this function. */
export async function getRules(offerSlug?: string): Promise<(Rule & { id: string })[]> {
  const rules = (await getCollection('rules')).map(({ id, data }) => ({ id, ...data }));
  return rules
    .filter((rule) => rule.published && (!offerSlug || rule.offers.includes(offerSlug)))
    .sort((a, b) => sortKey(a.date).localeCompare(sortKey(b.date)));
}
const sortKey = (date: string) => {
  const quarter = /Q([1-4])/.exec(date)?.[1];
  return date.length === 10 ? date : `${date.slice(-4)}-${quarter ? `0${Number(quarter) * 3 - 2}`.slice(-2) : '99'}`;
};

export async function getRule(id: string): Promise<Rule | undefined> {
  const entry = (await getCollection('rules')).find((candidate) => candidate.id === id);
  if (!entry) throw new Error(`No rule has the id "${id}". Check src/data/rules.yaml.`);
  return confirmedDeadline(entry.data);
}

/** Newest first. Stops the build when an article contains code or loads something from outside. */
export async function getInsights() {
  const insights = await getCollection('insights');
  for (const { id, rendered } of insights) checkArticle(rendered?.html ?? '', id);
  return insights.sort(
    (a, b) => b.data.publishedOn.getTime() - a.data.publishedOn.getTime(),
  );
}
