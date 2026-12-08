import { describe, expect, it } from 'vitest';
import { matchCustomers, nameKey, nextWeekday, parseQuickAdd } from './quickAdd';
import { qa, QA_EN } from '../i18n/quickAddStrings';

// Tuesday 8 Dec 2026, local time. Every date below is relative to this "now".
const NOW = new Date(2026, 11, 8, 10, 0, 0).getTime();
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();
const BOOK = [
  { id: 'c1', name: 'Musa Bello' },
  { id: 'c2', name: 'Musa Ali' },
  { id: 'c3', name: 'Sam' },
  { id: 'c4', name: 'Ama' },
];
const p = (s: string, customers = BOOK) => parseQuickAdd(s, { now: NOW, customers });

describe('quick add parser: the spec example', () => {
  it('reads "Musa 2 bags rice 5000 friday"', () => {
    const r = parseQuickAdd('Musa 2 bags rice 5000 friday', { now: NOW, customers: [] });
    expect(r.customerName).toBe('Musa');
    expect(r.isNew).toBe(true);
    expect(r.items).toBe('2 bags rice');
    expect(r.amountKobo).toBe(500000);
    expect(r.dueAt).toBe(day(2026, 12, 11));
    expect(r.dueKind).toBe('weekday');
    expect(r.canSave).toBe(true);
    expect(r.warnings).toEqual([]);
  });
  it('marks each word with what it was read as', () => {
    const r = parseQuickAdd('Musa 2 bags rice 5000 friday', { now: NOW, customers: [] });
    expect(r.tokens.map((t) => [t.text, t.kind])).toEqual([
      ['Musa', 'name'],
      ['2', 'items'],
      ['bags', 'items'],
      ['rice', 'items'],
      ['5000', 'amount'],
      ['friday', 'date'],
    ]);
  });
  it('is deterministic: same line and same day give the same result', () => {
    expect(p('Musa 2 bags rice 5000 friday')).toEqual(p('Musa 2 bags rice 5000 friday'));
  });
});

describe('quick add parser: amount', () => {
  it.each([
    ['Ada 5000', 500000],
    ['Ada 5,000', 500000],
    ['Ada 5k', 500000],
    ['Ada 1.5k', 150000],
    ['Ada 1,250.50', 125050],
    ['Ada ₦5000', 500000],
    ['Ada NGN5000', 500000],
    ['Ada for 5000', 500000],
  ])('%s -> %i', (line, kobo) => {
    expect(p(line).amountKobo).toBe(kobo);
  });
  it('takes the LAST bare number as the amount and keeps earlier ones in items', () => {
    const r = p('Ada 3 bags rice 2 bags beans 9000');
    expect(r.amountKobo).toBe(900000);
    expect(r.items).toBe('3 bags rice 2 bags beans');
  });
  it('a quantity is never the amount', () => {
    const r = p('Ada 2 bags rice');
    expect(r.amountKobo).toBeNull();
    expect(r.warnings).toContain('no-amount');
    expect(r.canSave).toBe(false);
    expect(r.items).toBe('2 bags rice');
  });
  it('a bare number with no unit is the amount when it is the only one', () => {
    expect(p('Ada rice 800').amountKobo).toBe(80000);
    // with no quantity word, the words before the number read as the name; the sheet lets the user fix it
    expect(p('Ada rice 800', []).customerName).toBe('Ada Rice');
  });
  it('glued quantities (2kg, 10pcs) stay in items', () => {
    const r = p('Ada 2kg sugar 10pcs soap 3,500');
    expect(r.items).toBe('2kg sugar 10pcs soap');
    expect(r.amountKobo).toBe(350000);
  });
  it('drops "for" right before the amount', () => {
    expect(p('Ada 2 bags rice for 5k').items).toBe('2 bags rice');
  });
  it('zero is not an amount', () => {
    const r = p('Ada 2 bags rice 0');
    expect(r.amountKobo).toBeNull();
    expect(r.canSave).toBe(false);
  });
});

describe('quick add parser: date words', () => {
  it('today / tomorrow', () => {
    expect(p('Ada 500 today')).toMatchObject({ dueAt: day(2026, 12, 8), dueKind: 'today' });
    expect(p('Ada 500 tomorrow')).toMatchObject({ dueAt: day(2026, 12, 9), dueKind: 'tomorrow' });
    expect(p('Ada 500 tmrw').dueAt).toBe(day(2026, 12, 9));
  });
  it('weekday names, full and short: the next one on or after today', () => {
    expect(p('Ada 500 fri').dueAt).toBe(day(2026, 12, 11));
    expect(p('Ada 500 Monday').dueAt).toBe(day(2026, 12, 14));
    expect(p('Ada 500 sat').dueAt).toBe(day(2026, 12, 12));
  });
  it('the weekday that is today reads as Today', () => {
    expect(p('Ada 500 tuesday')).toMatchObject({ dueAt: day(2026, 12, 8), dueKind: 'today' });
  });
  it('the day after today reads as Tomorrow', () => {
    expect(p('Ada 500 wednesday')).toMatchObject({ dueAt: day(2026, 12, 9), dueKind: 'tomorrow' });
  });
  it('"on friday" and "by fri" drop the joining word', () => {
    const r = p('Ada 2 bags rice 500 on friday');
    expect(r.items).toBe('2 bags rice');
    expect(p('Ada 2 bags rice 500 by fri').items).toBe('2 bags rice');
  });
  it('in N days / in a week / next week', () => {
    expect(p('Ada 500 in 3 days').dueAt).toBe(day(2026, 12, 11));
    expect(p('Ada 500 in a week').dueAt).toBe(day(2026, 12, 15));
    expect(p('Ada 500 next week').dueAt).toBe(day(2026, 12, 15));
  });
  it('calendar dates: ISO, day/month, "5 jan", "jan 5"', () => {
    expect(p('Ada 500 2026-12-20').dueAt).toBe(day(2026, 12, 20));
    expect(p('Ada 500 20/12').dueAt).toBe(day(2026, 12, 20));
    expect(p('Ada 500 20 dec').dueAt).toBe(day(2026, 12, 20));
    expect(p('Ada 500 jan 5').dueAt).toBe(day(2027, 1, 5));
    expect(p('Ada 500 5th jan').dueAt).toBe(day(2027, 1, 5));
  });
  it('the date numbers are not read as the amount', () => {
    const r = p('Ada 500 20 dec');
    expect(r.amountKobo).toBe(50000);
  });
  it('a date a few days back is flagged, not moved a year ahead', () => {
    const r = p('Ada 500 5 dec');
    expect(r.dueAt).toBeNull();
    expect(r.warnings).toContain('extra-words');
    expect(r.canSave).toBe(true);
  });
  it('a past ISO date is flagged and ignored', () => {
    const r = p('Ada 500 2026-12-01');
    expect(r.dueAt).toBeNull();
    expect(r.warnings).toContain('extra-words');
  });
  it('a second date is flagged and the first one wins', () => {
    const r = p('Ada 500 friday monday');
    expect(r.dueAt).toBe(day(2026, 12, 11));
    expect(r.warnings).toContain('extra-words');
  });
  it('no date words means no date', () => {
    expect(p('Ada 500')).toMatchObject({ dueAt: null, dueKind: null });
  });
  it('the first word is always the name, even when it looks like a date word', () => {
    expect(p('Sat 500 friday').customerName).toBe('Sat');
    expect(p('Tom 5000').customerName).toBe('Tom');
    expect(p('May 5000 fri').customerName).toBe('May');
  });
  it('nextWeekday keeps local midnight', () => {
    expect(nextWeekday(5, NOW)).toBe(day(2026, 12, 11));
  });
});

describe('quick add parser: customer', () => {
  it('a new name stays as typed, with a capital for an all-lowercase word', () => {
    expect(p('musa 2 bags rice 5000', []).customerName).toBe('Musa');
    expect(p('Amina Bello 3kg sugar 1,500', []).customerName).toBe('Amina Bello');
    expect(p('Mc Donald 3kg sugar 1,500', []).customerName).toBe('Mc Donald');
  });
  it('a name with no match is NEW (created only on Save)', () => {
    const r = p('Tunde 500');
    expect(r.isNew).toBe(true);
    expect(r.match.kind).toBe('none');
  });
  it('an exact match fills the existing customer: no NEW', () => {
    const r = p('sam 2 bags rice 5000');
    expect(r.isNew).toBe(false);
    expect(r.match.kind).toBe('exact');
    expect(r.match.customer?.id).toBe('c3');
    expect(r.customerName).toBe('Sam');
    expect(r.warnings).toEqual([]);
  });
  it('matching ignores case and accents', () => {
    expect(nameKey('  ÀMA  ')).toBe('ama');
    expect(p('AMA 500').match.customer?.id).toBe('c4');
  });
  it('a full-name match wins over a first-word match', () => {
    const r = p('Musa Ali 2 bags rice 5000');
    expect(r.match.customer?.id).toBe('c2');
    expect(r.warnings).toEqual([]);
  });
  it('several customers fit: fills the first and asks the user to check', () => {
    const r = p('Musa 2 bags rice 5000');
    expect(r.match.kind).toBe('multi');
    expect(r.match.matches.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(r.warnings).toContain('check-customer');
    expect(r.isNew).toBe(false);
  });
  it('one prefix match fills the customer with no warning', () => {
    const r = p('Bello 500', [{ id: 'x', name: 'Bello Stores' }]);
    expect(r.match.kind).toBe('partial');
    expect(r.customerName).toBe('Bello Stores');
    expect(r.warnings).toEqual([]);
  });
  it('a new full name that only starts like a customer is NEW, not merged into that customer', () => {
    const r = p('Musa Bello 500', [{ id: 'x', name: 'Musa Ali' }]);
    expect(r.isNew).toBe(true);
    expect(r.customerName).toBe('Musa Bello');
    expect(r.match.kind).toBe('none');
  });
  it('an existing whole name followed by item words keeps the customer and puts the rest in items', () => {
    const r = p('Sam rice 500');
    expect(r.match.customer?.id).toBe('c3');
    expect(r.items).toBe('rice');
  });
  it('no name at all blocks Save', () => {
    const r = p('', []);
    expect(r.customerName).toBe('');
    expect(r.canSave).toBe(false);
    expect(r.warnings).toContain('no-name');
  });
  it('a line that starts with a number has no name and cannot save', () => {
    const r = p('5000 rice', []);
    expect(r.amountKobo).toBe(500000);
    expect(r.customerName).toBe('');
    expect(r.canSave).toBe(false);
    expect(r.warnings).toContain('no-name');
  });
  it('matchCustomers ignores an empty name', () => {
    expect(matchCustomers('   ', BOOK).kind).toBe('none');
  });
});

describe('quick add parser: save gate', () => {
  it('needs both a name and an amount', () => {
    expect(p('Ada').canSave).toBe(false);
    expect(p('Ada rice').canSave).toBe(false);
    expect(p('Ada 500').canSave).toBe(true);
  });
  it('items are optional', () => {
    const r = p('Ada 500');
    expect(r.items).toBe('');
    expect(r.canSave).toBe(true);
  });
  it('items are capped at the note length of the entry form (120)', () => {
    const r = p(`Ada ${'rice '.repeat(40)}500`);
    expect(r.items.length).toBeLessThanOrEqual(120);
  });
  it('the unclear example from the spec: no amount, date still read', () => {
    const r = p('Musa 2 bags rice friday', []);
    expect(r.amountKobo).toBeNull();
    expect(r.dueKind).toBe('weekday');
    expect(r.warnings[0]).toBe('no-amount');
    expect(r.canSave).toBe(false);
  });
});

describe('quick add strings', () => {
  it('fills {{vars}}', () => {
    expect(qa('qa.amount', { sym: '₦' })).toBe('Amount (₦)');
  });
  it('Hausa and Yoruba use English until a native speaker writes them', () => {
    expect(Object.keys(QA_EN).length).toBeGreaterThan(20);
    expect(qa('qa.save')).toBe('Save in the book');
  });
  it('copy is region neutral: no Pidgin phrases', () => {
    const all = Object.values(QA_EN).join(' ').toLowerCase();
    for (const w of ['abeg', 'wahala', 'oga', 'dey ', 'na so', 'wetin']) expect(all).not.toContain(w);
  });
});
