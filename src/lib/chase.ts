import type { CustomerBalance, Entry } from './types';
import { daysOverdue as repoDaysOverdue } from '../db/repo';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ChaseItem {
  row: CustomerBalance;
  /** Whole days past the due date (min 1). */
  daysOverdue: number;
  /** balance (kobo) × days overdue — the ranking key. */
  score: number;
}

/**
 * "Today's 5 to chase": overdue customers (balance > 0 and due date passed), ranked by
 * amount owed × days overdue, highest first. Ties: bigger balance, then longer overdue, then name.
 */
export function rankTodaysChase(rows: CustomerBalance[], now = Date.now(), limit = 5): ChaseItem[] {
  const items: ChaseItem[] = [];
  for (const row of rows) {
    const due = row.customer.dueAt;
    // Calendar-day rule, same as repo.isOverdue: a customer whose "Will pay on" day is
    // today is DUE TODAY, not overdue (dueAt is local midnight, so `due < now` was true all day).
    if (row.customer.deletedAt || !due || row.balanceKobo <= 0) continue;
    const daysLate = repoDaysOverdue(row.customer, row.balanceKobo, now);
    if (daysLate == null) continue;
    items.push({ row, daysOverdue: daysLate, score: row.balanceKobo * daysLate });
  }
  items.sort(
    (a, b) =>
      b.score - a.score ||
      b.row.balanceKobo - a.row.balanceKobo ||
      b.daysOverdue - a.daysOverdue ||
      a.row.customer.name.localeCompare(b.row.customer.name),
  );
  return items.slice(0, limit);
}

/** Monday 00:00 (local) of the week containing `now`. */
export function weekStart(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const dow = (d.getDay() + 6) % 7; // Mon = 0 … Sun = 6
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

export interface WeeklyCollected {
  collectedKobo: number;
  paymentCount: number;
  customerCount: number;
  lastWeekKobo: number;
}

/** Payments recorded this calendar week (Mon–now) vs last week, live customers only. */
export function weeklyCollected(entries: Entry[], liveCustomerIds: Set<string>, now = Date.now()): WeeklyCollected {
  const start = weekStart(now);
  const prevStart = weekStart(start - DAY_MS);
  let collectedKobo = 0;
  let paymentCount = 0;
  let lastWeekKobo = 0;
  const payers = new Set<string>();
  for (const e of entries) {
    if (e.type !== 'payment' || e.deletedAt || !liveCustomerIds.has(e.customerId)) continue;
    if (e.occurredAt >= start && e.occurredAt <= now) {
      collectedKobo += e.amountKobo;
      paymentCount += 1;
      payers.add(e.customerId);
    } else if (e.occurredAt >= prevStart && e.occurredAt < start) {
      lastWeekKobo += e.amountKobo;
    }
  }
  return { collectedKobo, paymentCount, customerCount: payers.size, lastWeekKobo };
}
