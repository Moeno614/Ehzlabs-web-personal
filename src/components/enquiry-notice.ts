import { getCopy } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';
import { rateWindowMinutes, validate, type Outcome } from '../lib/enquiries.ts';

export type Rejection = Exclude<Outcome, { status: 303 }>;

export function enquiryNotice(result: Rejection, locale: Locale, contactEmail: string): string {
  const notices = getCopy(locale).pages.form.notices;
  if (result.status === 422) return notices.fix;
  if (result.notice === 'tooMany') return notices.tooMany(rateWindowMinutes);
  if (result.notice === 'trapped') {
    // A contact slot cannot help someone whose browser keeps filling the trap.
    const problems = validate({ email: contactEmail, message: result.values.message });
    return notices.trapped(problems.email ? undefined : contactEmail);
  }
  return notices[result.notice];
}
