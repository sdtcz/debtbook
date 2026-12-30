import { getLocale, type Locale } from '../i18n';
import { dueDateNamesFor, type DueDateNames } from './dueDateRegistry';

/**
 * Due-date text in the app's own language (not the phone's locale).
 *
 * English: unchanged, the phone's locale ("Fri, Dec 11").
 * Hausa / Yoruba: explicit day/month tables (at the end of i18n/locales/ha.ts and yo.ts) that
 * travel inside the lazy ha / yo string chunks, so nothing is added to startup JS. Many Android
 * WebViews lack ha/yo Intl data and silently fall back to English, so these paths never ask Intl.
 * The chunk is loaded before first render for a stored ha/yo language and before a language
 * switch completes (i18n localeReady / setLocale).
 */
function fill(pattern: string, d: Date, n: DueDateNames): string {
  return pattern.replace(/yyyy|E|MMM|d/g, (tok) => {
    if (tok === 'E') return n.weekdays[d.getDay()];
    if (tok === 'MMM') return n.months[d.getMonth()];
    if (tok === 'yyyy') return String(d.getFullYear());
    return String(d.getDate());
  });
}

const enWeekday = (d: Date): string => d.toLocaleDateString(undefined, { weekday: 'short' });
const enMonthDay = (d: Date): string => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Weekday name only, e.g. "Fri" / "Juma'a" / "Ẹtì" (quick-add date chip). */
export function formatDueWeekday(ts: number, locale: Locale = getLocale()): string {
  const d = new Date(ts);
  const n = dueDateNamesFor(locale);
  if (n) return n.weekdays[d.getDay()];
  return enWeekday(d);
}

/** Weekday + day + month, e.g. "Fri, Dec 11" / "Juma'a 1 Janairu" / "Ẹtì 1 Jánúárì" ("Pays on …" preview). */
export function formatDueWeekdayDate(ts: number, locale: Locale = getLocale()): string {
  const d = new Date(ts);
  const n = dueDateNamesFor(locale);
  if (n) return fill(n.weekdayMonthDay, d, n);
  return `${enWeekday(d)}, ${enMonthDay(d)}`;
}

/**
 * Day + month in the given (phone) locale, e.g. "Dec 11". Hausa / Yoruba app language:
 * e.g. "1 Janairu" / "1 Jánúárì" (Home row "will pay …").
 */
export function formatDueMonthDay(ts: number, deviceLoc: string | undefined, locale: Locale = getLocale()): string {
  const d = new Date(ts);
  const n = dueDateNamesFor(locale);
  if (n) return fill(n.monthDay, d, n);
  return d.toLocaleDateString(deviceLoc, { day: 'numeric', month: 'short' });
}

/**
 * Day + month + year, e.g. "11 Dec 2026". Hausa / Yoruba: "1 Janairu 2027" / "1 Jánúárì 2027"
 * (customer page "Due …").
 */
export function formatDueDate(ts: number, deviceLoc: string | undefined, locale: Locale = getLocale()): string {
  const d = new Date(ts);
  const n = dueDateNamesFor(locale);
  if (n) return fill(n.monthDayYear, d, n);
  return d.toLocaleDateString(deviceLoc, { day: 'numeric', month: 'short', year: 'numeric' });
}
