// English only. A translation also needs prefixed pages and form routes,
// locale-aware content IDs, equivalent links and translated data. See HANDOVER.md.
export const locales = ['en'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';

export const localeNames: Record<Locale, string> = {
  en: 'English',
};
