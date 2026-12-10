import { describe, expect, it } from 'vitest';
import { dt, dueTodayStripTitle, dueTodaySummary, isDueTodayRow, sortDueTodayUp } from './homeDueToday';
import type { Customer, CustomerBalance } from './types';

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
// Wed 9 Dec 2026, local time
const noon = new Date(2026, 11, 9, 12, 0, 0).getTime();
const startOfDay = new Date(2026, 11, 9, 0, 0, 0).getTime();
const endOfDay = new Date(2026, 11, 9, 23, 59, 59, 999).getTime();

function row(name: string, dueAt: number | undefined, balanceKobo: number, deletedAt?: number): CustomerBalance {
  const customer = { id: name, name, createdAt: noon - 30 * DAY, dueAt, deletedAt } as unknown as Customer;
  return { customer, balanceKobo, entryCount: 1 } as unknown as CustomerBalance;
}
const names = (rows: CustomerBalance[]) => rows.map((r) => r.customer.name);

describe('Home due-today state: detection by local calendar day', () => {
  it('is due today anywhere between 00:00 and 23:59:59 local', () => {
    expect(isDueTodayRow(row('a', startOfDay, 100), noon)).toBe(true);
    expect(isDueTodayRow(row('a', noon + 5 * HOUR, 100), noon)).toBe(true);
    expect(isDueTodayRow(row('a', endOfDay, 100), noon)).toBe(true);
    expect(isDueTodayRow(row('a', noon, startOfDay), noon)).toBe(true);
  });

  it('yesterday is overdue and tomorrow is upcoming, not due today', () => {
    expect(isDueTodayRow(row('y', startOfDay - 1, 100), noon)).toBe(false);
    expect(isDueTodayRow(row('t', endOfDay + 1, 100), noon)).toBe(false);
  });

  it('settled (balance 0), paid extra, no date or deleted customers are not due today', () => {
    expect(isDueTodayRow(row('s', noon, 0), noon)).toBe(false);
    expect(isDueTodayRow(row('x', noon, -100), noon)).toBe(false);
    expect(isDueTodayRow(row('n', undefined, 100), noon)).toBe(false);
    expect(isDueTodayRow(row('d', noon, 100, noon), noon)).toBe(false);
  });
});

describe('Home due-today state: summary + amber strip', () => {
  it('strip shows when customers are due today and nobody is overdue; totals their balances', () => {
    const s = dueTodaySummary(
      [row('Ama', noon, 1_800_000), row('Chidi', endOfDay, 1_200_000), row('Bola', noon + 3 * DAY, 500_000)],
      noon,
    );
    expect(s).toEqual({ count: 2, totalKobo: 3_000_000, overdueCount: 0, showStrip: true });
  });

  it('no strip when someone is also overdue (overdue stays primary)', () => {
    const s = dueTodaySummary([row('Ama', noon, 100), row('Late', noon - 2 * DAY, 100)], noon);
    expect(s.count).toBe(1);
    expect(s.overdueCount).toBe(1);
    expect(s.showStrip).toBe(false);
  });

  it('no strip when nobody is due today', () => {
    expect(dueTodaySummary([row('Late', noon - DAY, 100), row('Soon', noon + DAY, 100)], noon).showStrip).toBe(false);
    expect(dueTodaySummary([], noon).showStrip).toBe(false);
  });

  it('singular / plural headline', () => {
    expect(dueTodayStripTitle(1, '₦5,000')).toBe('1 customer due today · ₦5,000');
    expect(dueTodayStripTitle(2, '₦30,000')).toBe('2 customers due today · ₦30,000');
    expect(dt('stripSub')).toBe('Nobody is overdue. A friendly reminder today is enough.');
    expect(dt('chip')).toBe('Due today');
  });

  it('no "chase" wording in the due-today strings', () => {
    for (const k of ['stripOne', 'stripMany', 'stripSub', 'chip'] as const) {
      expect(dt(k).toLowerCase()).not.toContain('chase');
    }
  });
});

describe('Home due-today state: sort order', () => {
  it('puts due-today rows at the top when nobody is overdue', () => {
    const rows = [
      row('OldDebt', undefined, 900),
      row('Soon', noon + 2 * DAY, 100),
      row('Ama', noon, 100),
      row('Settled', undefined, 0),
      row('Chidi', endOfDay, 100),
    ];
    expect(names(sortDueTodayUp(rows, noon))).toEqual(['Ama', 'Chidi', 'OldDebt', 'Soon', 'Settled']);
  });

  it('keeps overdue first, then due today, then the rest', () => {
    const rows = [
      row('Late1', noon - 5 * DAY, 100),
      row('Owes', undefined, 100),
      row('Late2', noon - DAY, 100),
      row('Ama', noon, 100),
    ];
    expect(names(sortDueTodayUp(rows, noon))).toEqual(['Late1', 'Late2', 'Ama', 'Owes']);
  });

  it('returns the same array when nobody is due today', () => {
    const rows = [row('Late', noon - DAY, 100), row('Owes', undefined, 100)];
    expect(sortDueTodayUp(rows, noon)).toBe(rows);
  });
});

describe('Home due-today state: filter chip count', () => {
  it('chip count equals the due-today rows the chip filter would list', () => {
    const rows = [
      row('Ama', noon, 100),
      row('Paid', noon, 0),
      row('Late', noon - DAY, 100),
      row('Chidi', startOfDay, 100),
      row('Gone', noon, 100, noon),
    ];
    const s = dueTodaySummary(rows, noon);
    expect(s.count).toBe(2);
    expect(names(rows.filter((r) => isDueTodayRow(r, noon)))).toEqual(['Ama', 'Chidi']);
  });
});
