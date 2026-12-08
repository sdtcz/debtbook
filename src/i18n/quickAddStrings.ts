/**
 * Quick-add strings. Kept out of locales/en.ts on purpose: en.ts ships in the startup bundle (budget
 * 42 kB) and these are only needed once Home / the sheet is open.
 *
 * English only for now. Hausa and Yoruba fall back to English until a native speaker writes them.
 * TODO(native-review ha): add the Hausa strings below. Do not machine-translate.
 * TODO(native-review yo): add the Yoruba strings below. Do not machine-translate.
 * Words the parser reads (today, tomorrow, weekday names, units) are also English only for now.
 */
import { getLocale, type Locale } from './index';

export const QA_EN = {
  'qa.launch': 'Quick add',
  'qa.launchHint': 'Type one line, e.g. Musa 2 bags rice 5000 friday',
  'qa.title': 'Check this sale',
  'qa.sub': 'We read it this way. Fix anything, then save.',
  'qa.close': 'Close',
  'qa.inputLabel': 'What you sold',
  'qa.placeholder': 'Musa 2 bags rice 5000 friday',
  'qa.hintEmpty': 'Type who, what, how much, and the day they will pay. Nothing is saved until you tap Save.',
  'qa.readOk': 'Read on this phone, from your words. Nothing is saved yet.',
  'qa.readAs': 'We read:',
  'qa.customer': 'Customer',
  'qa.new': 'New',
  'qa.newHint': 'New customer. We will add them to your book when you save.',
  'qa.inBook': 'Already in your book.',
  'qa.pickOne': 'More than one customer fits. Tap one:',
  'qa.items': 'Items (optional)',
  'qa.amount': 'Amount ({{sym}})',
  'qa.amountHint': 'In {{sym}}, your book currency.',
  'qa.amountNeeded': 'Needed to save. In {{sym}}, your book currency.',
  'qa.amountPlaceholder': 'e.g. 5000 or 5k',
  'qa.nameNeeded': 'Needed to save.',
  'qa.warnAmount': "We couldn't read an amount. Add it below, then save. Nothing has been saved.",
  'qa.warnName': "We couldn't read a customer name. Add it below, then save. Nothing has been saved.",
  'qa.warnCheck': 'Is this the right customer? Check the name below.',
  'qa.warnExtra': "We didn't use every word, or a date has passed. Check the fields.",
  'qa.save': 'Save in the book',
  'qa.saving': 'Saving…',
  'qa.saved': 'Credit recorded · {{name}}',
  'qa.saveFailed': 'Could not save. Try again.',
} as const;

export type QaKey = keyof typeof QA_EN;

/** Per-language overrides. Empty until native review; missing keys use English. */
const QA_LOCALE: Partial<Record<Locale, Partial<Record<QaKey, string>>>> = {
  ha: {}, // TODO(native-review ha)
  yo: {}, // TODO(native-review yo)
};

export function qa(key: QaKey, vars?: Record<string, string | number>): string {
  const raw = QA_LOCALE[getLocale()]?.[key] ?? QA_EN[key];
  return vars ? raw.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? '')) : raw;
}
