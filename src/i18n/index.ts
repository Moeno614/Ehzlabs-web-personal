import { en, type Copy } from './en.ts';
import { defaultLocale, type Locale } from './locales.ts';

const copy: Record<Locale, Copy> = { en };

export const getCopy = (locale: Locale): Copy => copy[locale];

/** Path in a given language: "/trust" stays "/trust" in English, "/fr/trust" in French. */
export const localPath = (locale: Locale, path: string): string =>
  locale === defaultLocale ? path : `/${locale}${path === '/' ? '' : path}`;
