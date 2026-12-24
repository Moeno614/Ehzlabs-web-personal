import type { Locale } from '../i18n/locales.ts';

/** "2026-12-24" becomes "24 December 2026". Periods and [slots] stay as they are. */
export function formatDate(date: string | Date, locale: Locale): string {
  const text = date instanceof Date ? date.toISOString().slice(0, 10) : date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(text),
  );
}

export function formatMonth(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(date));
}
