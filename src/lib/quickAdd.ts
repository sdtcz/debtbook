/**
 * Quick-add: read one plain line ("Musa 2 bags rice 5000 friday") into a proposed credit sale.
 *
 * Offline and deterministic: no network, no AI, same input -> same output. The parser only PROPOSES;
 * the confirm sheet shows the fields, the user can edit them, and nothing is written until Save.
 * Spec: bashibook-mockups/SPEC.md ("Parser rules"). English words only; ha/yo words are a TODO for
 * native-speaker review (do not machine-translate them).
 */
import { parseAmount } from './money';

export type TokenKind = 'name' | 'items' | 'amount' | 'date';
export interface QaToken {
  text: string;
  start: number;
  end: number;
  kind: TokenKind;
}
export type DueKind = 'today' | 'tomorrow' | 'weekday' | 'date';
export type QaWarning =
  | 'no-amount'
  | 'no-name'
  | 'check-customer' // several matches, or only a partial (prefix) match
  | 'extra-words'; // a second date, a past date, or a number the parser could not place

export interface QaCustomer {
  id: string;
  name: string;
}
export type MatchKind = 'exact' | 'partial' | 'multi' | 'none';
export interface QaMatch {
  kind: MatchKind;
  /** True when the whole name matched (not just the start of it). */
  exactName: boolean;
  /** Best match (first of `matches`), when kind is not 'none'. */
  customer: QaCustomer | null;
  matches: QaCustomer[];
}

export interface QaParse {
  /** Name to show in the Customer field (matched customer's own name, or the typed name). */
  customerName: string;
  match: QaMatch;
  /** True when no existing customer matched: the customer is created only on Save. */
  isNew: boolean;
  items: string;
  /** Amount in minor units (kobo/cents) or null when none was read. */
  amountKobo: number | null;
  /** The amount as typed (e.g. "5k"), for the editable field. */
  amountText: string;
  /** Local midnight of the pay-by date, or null. */
  dueAt: number | null;
  dueKind: DueKind | null;
  tokens: QaToken[];
  warnings: QaWarning[];
  /** Save is allowed: a customer name and an amount > 0. */
  canSave: boolean;
}

const DAY_MS = 86400000;
const WEEKDAYS: Record<string, number> = {
  sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, weds: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6,
};
const MONTHS: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5,
  jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9,
  nov: 10, november: 10, dec: 11, december: 11,
};
/** Units that make a number a quantity ("2 bags"), not an amount. */
const UNITS = new Set([
  'bag', 'bags', 'sack', 'sacks', 'crate', 'crates', 'carton', 'cartons', 'piece', 'pieces', 'pc', 'pcs',
  'kg', 'kgs', 'g', 'litre', 'litres', 'liter', 'liters', 'l', 'ltr', 'ltrs', 'tin', 'tins', 'bottle', 'bottles',
  'pack', 'packs', 'packet', 'packets', 'box', 'boxes', 'bunch', 'bunches', 'dozen', 'yard', 'yards',
  'pair', 'pairs', 'cup', 'cups', 'bundle', 'bundles', 'tuber', 'tubers', 'basket', 'baskets', 'gallon',
  'gallons', 'sachet', 'sachets', 'tray', 'trays', 'roll', 'rolls', 'x',
]);
/** Joining words dropped when they sit right before an amount or a date ("for 5000", "on friday"). */
const FILLERS = new Set(['for', 'at', '@', 'on', 'by', 'till', 'until', 'before', 'pays', 'pay', 'will']);

const startOfDay = (t: number): number => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const addDays = (dayStart: number, n: number): number => {
  const d = new Date(dayStart);
  d.setDate(d.getDate() + n);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const lc = (s: string): string => s.toLowerCase();
const stripPunct = (s: string): string => s.replace(/^[,;:]+|[,;:]+$/g, '');

/** Case/diacritic-insensitive key for name matching. */
export function nameKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Match typed words against the book's customers (case-insensitive).
 * exact: whole name equals the words. partial: a customer's name starts with the words.
 * multi: more than one customer fits. none: nobody (a NEW customer, created only on Save).
 */
export function matchCustomers(name: string, customers: readonly QaCustomer[]): QaMatch {
  const key = nameKey(name);
  if (!key) return { kind: 'none', exactName: false, customer: null, matches: [] };
  const exact = customers.filter((c) => nameKey(c.name) === key);
  if (exact.length) return { kind: exact.length > 1 ? 'multi' : 'exact', exactName: true, customer: exact[0], matches: exact };
  const partial = customers.filter((c) => nameKey(c.name).startsWith(key + ' '));
  if (partial.length) return { kind: partial.length > 1 ? 'multi' : 'partial', exactName: false, customer: partial[0], matches: partial };
  return { kind: 'none', exactName: false, customer: null, matches: [] };
}

/** Next date (local midnight) for a weekday; today counts as today. */
export function nextWeekday(weekday: number, now: number): number {
  const today = startOfDay(now);
  const diff = (weekday - new Date(today).getDay() + 7) % 7;
  return addDays(today, diff);
}

interface Tok {
  text: string;
  start: number;
  end: number;
  used: boolean;
  kind?: TokenKind;
}

function tokenize(input: string): Tok[] {
  const out: Tok[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) out.push({ text: m[0], start: m.index, end: m.index + m[0].length, used: false });
  return out;
}

const isNumberish = (w: string): boolean => /^\p{Sc}?\d[\d,]*(\.\d+)?k?$/iu.test(w) || /^[A-Za-z]{3}\d[\d,]*(\.\d+)?k?$/.test(w);
const isPlainInt = (w: string): boolean => /^\d+$/.test(w);
const isQtyGlued = (w: string): boolean => {
  const m = /^(\d+(?:\.\d+)?)([a-z]+)$/i.exec(w);
  return !!m && UNITS.has(lc(m[2])) && lc(m[2]) !== 'k';
};

function mark(toks: Tok[], i: number, kind: TokenKind): void {
  toks[i].used = true;
  toks[i].kind = kind;
}

/** Date words -> a due date. Returns the consumed token indexes or null. */
function readDate(
  toks: Tok[],
  i: number,
  now: number,
): { idx: number[]; dueAt: number; kind: DueKind; past?: boolean } | null {
  const w = lc(stripPunct(toks[i].text));
  const today = startOfDay(now);
  if (w === 'today' || w === 'tonight') return { idx: [i], dueAt: today, kind: 'today' };
  if (w === 'tomorrow' || w === 'tmrw' || w === 'tmr') return { idx: [i], dueAt: addDays(today, 1), kind: 'tomorrow' };
  if (w in WEEKDAYS) {
    const at = nextWeekday(WEEKDAYS[w], now);
    return { idx: [i], dueAt: at, kind: at === today ? 'today' : at === addDays(today, 1) ? 'tomorrow' : 'weekday' };
  }
  const next = lc(toks[i + 1]?.text ?? '');
  const next2 = lc(toks[i + 2]?.text ?? '');
  if (w === 'in' && /^\d{1,3}$/.test(next) && /^days?$/.test(next2)) {
    return { idx: [i, i + 1, i + 2], dueAt: addDays(today, Number(next)), kind: 'date' };
  }
  if (w === 'in' && next === 'a' && next2 === 'week') return { idx: [i, i + 1, i + 2], dueAt: addDays(today, 7), kind: 'date' };
  if (w === 'next' && next === 'week') return { idx: [i, i + 1], dueAt: addDays(today, 7), kind: 'date' };
  // ISO 2026-12-05
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (d.getMonth() === Number(m[2]) - 1) return { idx: [i], dueAt: d.getTime(), kind: 'date', past: d.getTime() < today };
  }
  // 5/12 (day first, like most of the shops' markets; the sheet shows the resolved date so it can be checked)
  m = /^(\d{1,2})\/(\d{1,2})$/.exec(w);
  if (m) {
    const r = dayMonth(Number(m[1]), Number(m[2]) - 1, now);
    if (r) return { idx: [i], dueAt: r.at, kind: 'date', past: r.past };
  }
  // "5 dec" / "5th dec" / "dec 5"
  m = /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(w);
  if (m && next in MONTHS) {
    const r = dayMonth(Number(m[1]), MONTHS[next], now);
    if (r) return { idx: [i, i + 1], dueAt: r.at, kind: 'date', past: r.past };
  }
  if (w in MONTHS && /^\d{1,2}(?:st|nd|rd|th)?$/.test(next)) {
    const r = dayMonth(parseInt(next, 10), MONTHS[w], now);
    if (r) return { idx: [i, i + 1], dueAt: r.at, kind: 'date', past: r.past };
  }
  return null;
}

/**
 * A day+month with no year: this year, or next year once it is more than a month behind us.
 * A date a few days back is returned as is (past), so the sheet can say so instead of jumping a year.
 */
function dayMonth(day: number, month: number, now: number): { at: number; past: boolean } | null {
  const today = startOfDay(now);
  const year = new Date(today).getFullYear();
  const d = new Date(year, month, day);
  if (d.getMonth() !== month || day < 1) return null;
  if (d.getTime() >= today) return { at: d.getTime(), past: false };
  if (today - d.getTime() <= 31 * DAY_MS) return { at: d.getTime(), past: true };
  return { at: new Date(year + 1, month, day).getTime(), past: false };
}

function titleCase(name: string): string {
  // Keep what the user typed, except an all-lowercase word gets a capital ("musa" -> "Musa").
  return name
    .split(' ')
    .map((w) => (w && w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export function parseQuickAdd(
  input: string,
  opts: { now?: number; customers?: readonly QaCustomer[] } = {},
): QaParse {
  const now = opts.now ?? Date.now();
  const customers = opts.customers ?? [];
  const toks = tokenize(input);
  const warnings: QaWarning[] = [];

  // 1) Date words. The first word is always the start of the name ("Sat", "Mon", "May" can be names).
  let dueAt: number | null = null;
  let dueKind: DueKind | null = null;
  for (let i = 1; i < toks.length; i++) {
    if (toks[i].used) continue;
    const r = readDate(toks, i, now);
    if (!r || r.idx.some((j) => toks[j].used)) continue;
    r.idx.forEach((j) => mark(toks, j, 'date'));
    if (dueAt !== null || r.past) warnings.push('extra-words'); // a second date or a past date: keep the first
    else {
      dueAt = r.dueAt;
      dueKind = r.kind;
    }
    // swallow a joining word right before ("on friday", "by 5/12")
    const before = r.idx[0] - 1;
    if (before > 0 && !toks[before].used && FILLERS.has(lc(toks[before].text))) mark(toks, before, 'date');
  }

  // 2) Quantities: number + unit ("2 bags", "2kg", "2x"). They belong to Items.
  const qty = new Set<number>();
  for (let i = 1; i < toks.length; i++) {
    const t = toks[i];
    if (t.used) continue;
    if (isQtyGlued(t.text)) {
      qty.add(i);
      continue;
    }
    const nxt = toks[i + 1];
    if (/^\d+(?:\.\d+)?$/.test(t.text) && nxt && !nxt.used && UNITS.has(lc(stripPunct(nxt.text)))) {
      qty.add(i);
      qty.add(i + 1);
    }
  }

  // A line that starts with a number has no name to read: the first word is then free to be the amount.
  const noLeadName = toks.length > 0 && isNumberish(toks[0].text);
  const from = noLeadName ? 0 : 1;

  // 3) Amount: the last number-like word that is not a quantity.
  let amountKobo: number | null = null;
  let amountText = '';
  for (let i = toks.length - 1; i >= from; i--) {
    const t = toks[i];
    if (t.used || qty.has(i) || !isNumberish(t.text)) continue;
    const k = parseAmount(stripPunct(t.text));
    if (k === null || k <= 0) continue;
    amountKobo = k;
    amountText = stripPunct(t.text);
    mark(toks, i, 'amount');
    const before = i - 1;
    if (before > 0 && !toks[before].used && FILLERS.has(lc(toks[before].text))) mark(toks, before, 'amount');
    break;
  }

  // 4) Customer: leading words up to the first number, quantity, date or amount.
  let leadEnd = toks.findIndex((t, i) => i > 0 && (t.used || qty.has(i) || isNumberish(t.text)));
  if (leadEnd === -1) leadEnd = toks.length;
  const lead = noLeadName ? [] : toks.slice(0, leadEnd);
  let name = '';
  let match: QaMatch = { kind: 'none', exactName: false, customer: null, matches: [] };
  let nameWords = 0;
  // Existing customer: the longest run of leading words that is a whole customer name ("Sam rice 500" ->
  // Sam + items "rice"), else ALL the leading words as the start of one name ("Musa" -> Musa Ali).
  // A new full name that merely starts like a customer's ("Musa Bello" vs "Musa Ali") is NEW, never
  // merged into the wrong person's book.
  for (let k = lead.length; k >= 1 && !nameWords; k--) {
    const m = matchCustomers(lead.slice(0, k).map((t) => t.text).join(' '), customers);
    if (m.kind !== 'none' && m.exactName) {
      match = m;
      nameWords = k;
    }
  }
  if (!nameWords && lead.length) {
    const m = matchCustomers(lead.map((t) => t.text).join(' '), customers);
    if (m.kind !== 'none') {
      match = m;
      nameWords = lead.length;
    }
  }
  if (nameWords) {
    name = match.customer!.name;
    // Several customers fit: fill the first and ask the user to check (the sheet offers each one).
    if (match.kind === 'multi') warnings.push('check-customer');
  } else {
    nameWords = lead.length;
    name = titleCase(lead.map((t) => stripPunct(t.text)).join(' ').trim());
  }
  for (let i = 0; i < nameWords; i++) mark(toks, i, 'name');

  // 5) Items: every remaining word, in the order typed ("2 bags rice").
  const itemIdx: number[] = [];
  toks.forEach((t, i) => {
    if (!t.used) itemIdx.push(i);
  });
  for (const i of itemIdx) {
    mark(toks, i, 'items');
    // a digit-led word that is no quantity, amount or date (e.g. "12abc") could not be placed
    if (/^\d/.test(toks[i].text) && !qty.has(i) && !isPlainInt(toks[i].text) && !isNumberish(toks[i].text) && !isQtyGlued(toks[i].text)) {
      warnings.push('extra-words');
    }
  }
  const items = itemIdx.map((i) => stripPunct(toks[i].text)).filter(Boolean).join(' ').slice(0, 120);

  if (!name) warnings.unshift('no-name');
  if (amountKobo === null) warnings.unshift('no-amount');

  const tokens: QaToken[] = toks
    .filter((t) => t.kind)
    .map((t) => ({ text: t.text, start: t.start, end: t.end, kind: t.kind as TokenKind }));

  return {
    customerName: name,
    match,
    isNew: !!name && match.kind === 'none',
    items,
    amountKobo,
    amountText,
    dueAt,
    dueKind,
    tokens,
    warnings: [...new Set(warnings)],
    canSave: !!name && amountKobo !== null && amountKobo > 0,
  };
}
