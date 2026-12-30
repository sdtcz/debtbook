export interface DueDateNames {
  /** Sunday first, matching Date#getDay(). */
  weekdays: readonly [string, string, string, string, string, string, string];
  /** January first. */
  months: readonly [string, string, string, string, string, string, string, string, string, string, string, string];
  /** Weekday + day + month. Tokens: E = weekday, d = day of month, MMM = month. */
  weekdayMonthDay: string;
  /** Day + month. */
  monthDay: string;
  /** Day + month + year (customer page "Due …"). Token yyyy = year. */
  monthDayYear: string;
}

/** Registry for the ha / yo due-date tables, which ship inside the lazy ha / yo string chunks. */
const tables: Partial<Record<'ha' | 'yo', DueDateNames>> = {};

export function registerDueDateNames(locale: 'ha' | 'yo', names: DueDateNames): void {
  tables[locale] = names;
}

export function dueDateNamesFor(locale: string): DueDateNames | undefined {
  return locale === 'ha' || locale === 'yo' ? tables[locale] : undefined;
}
