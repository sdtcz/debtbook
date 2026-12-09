import { describe, expect, it } from 'vitest';
import { chaseNoticeBody, chasePromptCount, countDueToday } from './chaseNotice';
import type { Customer, CustomerBalance } from './types';

const DAY = 24 * 60 * 60 * 1000;
const noon = new Date(2026, 11, 9, 12, 0, 0).getTime(); // Wed 9 Dec 2026, local noon

function row(name: string, dueAt: number | undefined, balanceKobo: number, deletedAt?: number): CustomerBalance {
  const customer = { id: name, name, createdAt: noon - 30 * DAY, dueAt, deletedAt } as unknown as Customer;
  return { customer, balanceKobo, entryCount: 1 } as unknown as CustomerBalance;
}

describe('daily chase notification: DUE TODAY (Dec 9 2026 scan, backlog #4)', () => {
  it('counts customers whose pay-by day is today and who still owe', () => {
    const rows = [
      row('due-today', noon + 3 * 60 * 60 * 1000, 5000),
      row('due-today-paid', noon, 0),
      row('tomorrow', noon + DAY, 5000),
      row('passed', noon - 2 * DAY, 5000),
      row('deleted', noon, 5000, noon),
      row('no-date', undefined, 5000),
    ];
    expect(countDueToday(rows, noon)).toBe(1);
  });

  it('English: due today only', () => {
    expect(chaseNoticeBody(0, 1, 'en')).toBe('1 customer due today. Open to remind on WhatsApp.');
    expect(chaseNoticeBody(0, 3, 'en')).toBe('3 customers due today. Open to remind on WhatsApp.');
  });

  it('English: overdue and due today together', () => {
    expect(chaseNoticeBody(2, 1, 'en')).toBe('2 customer(s) overdue · 1 due today. Open to remind on WhatsApp.');
  });

  it('no one due today: keep the existing overdue-only body', () => {
    expect(chaseNoticeBody(2, 0, 'en')).toBeNull();
  });

  it('Hausa/Yoruba: unchanged (no due-today wording until a native-speaker check)', () => {
    expect(chaseNoticeBody(0, 2, 'ha')).toBeNull();
    expect(chaseNoticeBody(2, 2, 'yo')).toBeNull();
    expect(chasePromptCount(0, 2, 'ha')).toBe(0);
    expect(chasePromptCount(0, 2, 'yo')).toBe(0);
    expect(chasePromptCount(1, 2, 'yo')).toBe(1);
  });

  it('English: the daily prompt fires when someone is due today, even with no overdue', () => {
    expect(chasePromptCount(0, 1, 'en')).toBe(1);
    expect(chasePromptCount(0, 0, 'en')).toBe(0);
  });
});
