import { dueState } from '../db/repo';
import type { CustomerBalance } from './types';

/**
 * Home "due today" state (Figma Bro mockup, 9 Dec 2026; Stephen: keep the stats cards, solid teal Remind).
 *
 * When one or more customers promised to pay TODAY and nobody is overdue, Home shows a calm amber
 * strip in the hero ("2 customers due today · ₦30,000 / Nobody is overdue. A friendly reminder
 * today is enough."), a "Due today (N)" chip, and the due-today rows sorted to the top.
 * When someone is also overdue, the existing overdue treatment stays primary (no strip); the
 * due-today rows are still badged and sorted right after the overdue ones.
 *
 * Strings live here, not in locales/en.ts, because en.ts ships in startup JS (42 kB budget) and this
 * is only needed on Home. English only; Hausa / Yoruba fall back to English.
 * TODO(native-review ha): due-today strip + chip wording. Do not machine-translate.
 * TODO(native-review yo): due-today strip + chip wording. Do not machine-translate.
 */
const EN = {
  stripOne: '1 customer due today · {{amount}}',
  stripMany: '{{n}} customers due today · {{amount}}',
  stripSub: 'Nobody is overdue. A friendly reminder today is enough.',
  chip: 'Due today',
} as const;

export type DueTodayKey = keyof typeof EN;

export function dt(key: DueTodayKey, vars?: Record<string, string | number>): string {
  const raw: string = EN[key];
  return vars ? raw.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? '')) : raw;
}

export function isDueTodayRow(r: CustomerBalance, now = Date.now()): boolean {
  return !r.customer.deletedAt && dueState(r.customer, r.balanceKobo, now) === 'today';
}

export interface DueTodaySummary {
  /** Customers whose pay-by day is today and who still owe. */
  count: number;
  /** What those customers owe, in hundredths of the shop currency. */
  totalKobo: number;
  overdueCount: number;
  /** Amber hero strip: only when someone is due today and nobody is overdue. */
  showStrip: boolean;
}

export function dueTodaySummary(rows: CustomerBalance[], now = Date.now()): DueTodaySummary {
  let count = 0;
  let totalKobo = 0;
  let overdueCount = 0;
  for (const r of rows) {
    if (r.customer.deletedAt) continue;
    const s = dueState(r.customer, r.balanceKobo, now);
    if (s === 'today') {
      count += 1;
      totalKobo += r.balanceKobo;
    } else if (s === 'passed') {
      overdueCount += 1;
    }
  }
  return { count, totalKobo, overdueCount, showStrip: count > 0 && overdueCount === 0 };
}

/** Strip headline, singular / plural. */
export function dueTodayStripTitle(count: number, amount: string): string {
  return count === 1 ? dt('stripOne', { amount }) : dt('stripMany', { n: count, amount });
}

/**
 * Stable reorder for Home: overdue first (existing order), then due today, then everyone else.
 * Returns the same array when nobody is due today, so normal days are untouched.
 */
export function sortDueTodayUp(rows: CustomerBalance[], now = Date.now()): CustomerBalance[] {
  if (!rows.some((r) => isDueTodayRow(r, now))) return rows;
  const overdue: CustomerBalance[] = [];
  const today: CustomerBalance[] = [];
  const rest: CustomerBalance[] = [];
  for (const r of rows) {
    const s = r.customer.deletedAt ? 'none' : dueState(r.customer, r.balanceKobo, now);
    (s === 'passed' ? overdue : s === 'today' ? today : rest).push(r);
  }
  return [...overdue, ...today, ...rest];
}
