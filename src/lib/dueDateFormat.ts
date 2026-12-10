import { getLocale, type Locale } from '../i18n';
import { dueDateNamesFor, type DueDateNames } from './dueDateRegistry';


/**
 * Due-date text in the app's own language (not the phone's locale).
 *
 * English: unchanged, the phone's locale ("Fri, Dec 11").
 * Hausa / Yoruba: static CLDR tables (at the end of i18n/locales/ha.ts and yo.ts) that travel inside the lazy ha / yo string
 * chunks, so nothing is added to startup JS. The chunk is loaded before first render for a stored
 * ha/yo language and before a language switch completes (i18n localeReady / setLocale).
 */
function fill(pattern: string, d: Date, n: DueDateNames): string {
  return pattern.replace(/E|MMM|d/g, (tok) =>
    tok === 'E' ? n.weekdays[d.getDay()] : tok === 'MMM' ? n.months[d.getMonth()] : String(d.getDate()),
  );
}

const enWeekday = (d: Date): string => d.toLocaleDateString(undefined, { weekday: 'short' });
const enMonthDay = (d: Date): string => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Weekday name only, e.g. "Fri" / "Jum" / "Ọjọ́ Ẹtì" (quick-add date chip). */
export function formatDueWeekday(ts: number, locale: Locale = getLocale()): string {
  const d = new Date(ts);
  const n = dueDateNamesFor(locale);
  if (n) return n.weekdays[d.getDay()];
  return enWeekday(d);
}

/** Weekday + day + month, e.g. "Fri, Dec 11" / "Jum, Dis 11" / "11 Oṣù Ọ̀pẹ̀, Ọjọ́ Ẹtì" ("Pays on …" preview). */
export function formatDueWeekdayDate(ts: number, locale: Locale = getLocale()): string {
  const d = new Date(ts);
  const n = dueDateNamesFor(locale);
  if (n) return fill(n.weekdayMonthDay, d, n);
  return `${enWeekday(d)}, ${enMonthDay(d)}`;
}

/**
 * Day + month in the given (phone) locale, e.g. "Dec 11". Hausa / Yoruba app language: CLDR MMMd,
 * e.g. "Dis 11" / "11 Oṣù Ọ̀pẹ̀" (Home row "will pay …").
 */
export function formatDueMonthDay(ts: number, deviceLoc: string | undefined, locale: Locale = getLocale()): string {
  const d = new Date(ts);
  const n = dueDateNamesFor(locale);
  if (n) return fill(n.monthDay, d, n);
  return d.toLocaleDateString(deviceLoc, { day: 'numeric', month: 'short' });
}
