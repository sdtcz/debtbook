import { getLocale } from '../i18n';
import type { CustomerBalance } from './types';
import { dueState } from '../db/repo';

/**
 * Daily chase notification wording when customers are DUE TODAY (their "Will pay on" day).
 *
 * English only for now. Hausa and Yoruba keep the existing overdue-only body and only fire when
 * someone is overdue, until a native speaker writes the due-today lines.
 * Dec 9 2026: re-checked for the ha/yo due-date work. The repo still has no ha/yo text for this
 * notification (only the customer-facing remind.dueToday and the home.dueToday badge), so it stays
 * English only.
 * TODO(native-review ha): due-today notification wording.
 * TODO(native-review yo): due-today notification wording.
 */
const EN = {
  dueOne: '1 customer due today. Open to remind on WhatsApp.',
  dueMany: '{{d}} customers due today. Open to remind on WhatsApp.',
  both: '{{n}} customer(s) overdue · {{d}} due today. Open to remind on WhatsApp.',
};

/** Customers whose pay-by day is today and who still owe (balance > 0, not deleted). */
export function countDueToday(rows: CustomerBalance[], now = Date.now()): number {
  let n = 0;
  for (const r of rows) {
    if (r.customer.deletedAt) continue;
    if (dueState(r.customer, r.balanceKobo, now) === 'today') n += 1;
  }
  return n;
}

/** Should the daily chase prompt + notification fire today? Overdue as before; in English also when anyone is due today. */
export function chasePromptCount(overdueCount: number, dueTodayCount: number, locale = getLocale()): number {
  return locale === 'en' ? overdueCount + dueTodayCount : overdueCount;
}

/**
 * Notification body. Returns null to keep the existing overdue-only body (chase.notificationBody):
 * no one due today, or a non-English locale.
 */
export function chaseNoticeBody(overdueCount: number, dueTodayCount: number, locale = getLocale()): string | null {
  if (locale !== 'en' || dueTodayCount < 1) return null;
  if (overdueCount < 1) {
    return dueTodayCount === 1 ? EN.dueOne : EN.dueMany.replace('{{d}}', String(dueTodayCount));
  }
  return EN.both.replace('{{n}}', String(overdueCount)).replace('{{d}}', String(dueTodayCount));
}
