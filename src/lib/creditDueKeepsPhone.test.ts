import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import src from '../pages/EntryFormPage.tsx?raw';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDbCache } from '../db/schema';
import {
  dueAtForCreditSale,
  dueState,
  getCustomer,
  setCustomerDueAt,
  upsertCustomer,
} from '../db/repo';

const DAY = 24 * 60 * 60 * 1000;

beforeEach(() => {
  resetDbCache();
  (globalThis as { indexedDB: IDBFactory }).indexedDB = new IDBFactory();
});

describe('setCustomerDueAt (credit entry "Will pay on")', () => {
  it('keeps phone, note and credit limit when setting a pay-by date', async () => {
    const c = await upsertCustomer({
      name: 'Ada',
      phone: '08031234567',
      note: 'blue door',
      creditLimitKobo: 500000,
    });
    const due = Date.now() + 3 * DAY;
    await setCustomerDueAt(c.id, due);
    const after = await getCustomer(c.id);
    expect(after?.phone).toBe('08031234567');
    expect(after?.note).toBe('blue door');
    expect(after?.creditLimitKobo).toBe(500000);
    expect(after?.name).toBe('Ada');
    expect(after?.dueAt).toBe(due);
  });

  it('null clears only the date', async () => {
    const c = await upsertCustomer({ name: 'Bola', phone: '0802', dueAt: Date.now() - DAY });
    await setCustomerDueAt(c.id, null);
    const after = await getCustomer(c.id);
    expect(after?.dueAt).toBeUndefined();
    expect(after?.phone).toBe('0802');
  });

  it('ignores missing customers', async () => {
    expect(await setCustomerDueAt('nope', Date.now())).toBeUndefined();
  });
});

describe('dueAtForCreditSale', () => {
  const now = new Date(2026, 10, 30, 12).getTime();
  const past = now - 5 * DAY;
  const future = now + 2 * DAY;

  it('a picked date always wins', () => {
    expect(dueAtForCreditSale({ pickedDueAt: future, existingDueAt: past, balanceBeforeKobo: 100, now })).toBe(future);
  });

  it('clears a passed date left from a settled debt when no date is picked', () => {
    expect(dueAtForCreditSale({ pickedDueAt: null, existingDueAt: past, balanceBeforeKobo: 0, now })).toBeNull();
    expect(dueAtForCreditSale({ pickedDueAt: null, existingDueAt: past, balanceBeforeKobo: -500, now })).toBeNull();
  });

  it('keeps the date while the customer still owes (it really is overdue)', () => {
    expect(dueAtForCreditSale({ pickedDueAt: null, existingDueAt: past, balanceBeforeKobo: 100, now })).toBeUndefined();
  });

  it('keeps a future or today date, and does nothing without a date or a known balance', () => {
    expect(dueAtForCreditSale({ pickedDueAt: null, existingDueAt: future, balanceBeforeKobo: 0, now })).toBeUndefined();
    expect(dueAtForCreditSale({ pickedDueAt: null, existingDueAt: now, balanceBeforeKobo: 0, now })).toBeUndefined();
    expect(dueAtForCreditSale({ pickedDueAt: null, balanceBeforeKobo: 0, now })).toBeUndefined();
    expect(dueAtForCreditSale({ pickedDueAt: null, existingDueAt: past, balanceBeforeKobo: null, now })).toBeUndefined();
  });

  it('after clearing, new credit is not shown as DATE PASSED', async () => {
    const c = await upsertCustomer({ name: 'Chidi', phone: '0803', dueAt: past });
    expect(dueState(c, 1000, now)).toBe('passed');
    const next = dueAtForCreditSale({ pickedDueAt: null, existingDueAt: c.dueAt, balanceBeforeKobo: 0, now });
    const after = await setCustomerDueAt(c.id, next as null);
    expect(dueState(after!, 1000, now)).toBe('none');
    expect(after?.phone).toBe('0803');
  });
});

describe('EntryFormPage wiring', () => {
  it('no longer calls upsertCustomer (full replace) from the credit form', () => {
    expect(src).not.toMatch(/upsertCustomer\(/);
    expect(src).toMatch(/setCustomerDueAt\(/);
    expect(src).toMatch(/dueAtForCreditSale\(/);
  });
});
