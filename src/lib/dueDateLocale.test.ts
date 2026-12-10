import { afterEach, describe, expect, it } from 'vitest';
import { setLocale, t } from '../i18n';
import { formatDueMonthDay, formatDueWeekday, formatDueWeekdayDate } from './dueDateFormat';
import { dueDateNamesFor } from './dueDateRegistry';
import { ha } from '../i18n/locales/ha';
import { yo } from '../i18n/locales/yo';

// Fri 11 Dec 2026, Sat 12 Dec, Sun 13 Dec, Thu 1 Jan 2026 (local time, as the app uses local dates).
const fri = new Date(2026, 11, 11, 12).getTime();
const sat = new Date(2026, 11, 12, 12).getTime();
const sun = new Date(2026, 11, 13, 12).getTime();
const thuJan1 = new Date(2026, 0, 1, 12).getTime();

const enWeekdayDate = (ts: number) => {
  const d = new Date(ts);
  return `${d.toLocaleDateString(undefined, { weekday: 'short' })}, ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
};

afterEach(async () => {
  await setLocale('en');
});

describe('due dates in Hausa / Yoruba (CLDR tables)', () => {
  it('tables are registered when the ha / yo language chunk loads', async () => {
    expect(dueDateNamesFor('ha')).toBeUndefined();
    await setLocale('ha');
    expect(dueDateNamesFor('ha')?.weekdays[5]).toBe('Jum');
    await setLocale('yo');
    expect(dueDateNamesFor('yo')?.weekdays[5]).toBe('Ọjọ́ Ẹtì');
  });

  it('Hausa: weekday + day + month ("Pays on …" preview, quick-add confirm sheet)', async () => {
    await setLocale('ha');
    expect(formatDueWeekdayDate(fri)).toBe('Jum, Dis 11');
    expect(t('home.chipPaysOn', { day: formatDueWeekdayDate(fri) })).toBe('Za a biya Jum, Dis 11');
  });

  it('Yoruba: day + month, then weekday, with exact diacritics', async () => {
    await setLocale('yo');
    expect(formatDueWeekdayDate(fri)).toBe('11 Oṣù Ọ̀pẹ̀, Ọjọ́ Ẹtì');
    expect(t('home.chipPaysOn', { day: formatDueWeekdayDate(fri) })).toBe('Yóò san ní 11 Oṣù Ọ̀pẹ̀, Ọjọ́ Ẹtì');
  });

  it('weekday-only chip (quick add)', async () => {
    await setLocale('ha');
    expect(formatDueWeekday(fri)).toBe('Jum');
    await setLocale('yo');
    expect(formatDueWeekday(fri)).toBe('Ọjọ́ Ẹtì');
  });

  it('Home row "will pay …" day + month', async () => {
    await setLocale('ha');
    expect(formatDueMonthDay(fri, undefined)).toBe('Dis 11');
    await setLocale('yo');
    expect(formatDueMonthDay(fri, undefined)).toBe('11 Oṣù Ọ̀pẹ̀');
  });

  it('today / tomorrow edge: the date itself is always the weekday + date, never a relative word', async () => {
    await setLocale('ha');
    expect(formatDueWeekdayDate(sat)).toBe('Asa, Dis 12');
    expect(formatDueWeekdayDate(sun)).toBe('Lah, Dis 13');
    await setLocale('yo');
    expect(formatDueWeekdayDate(sat)).toBe('12 Oṣù Ọ̀pẹ̀, Ọjọ́ Àbámẹ́ta');
    expect(formatDueWeekdayDate(sun)).toBe('13 Oṣù Ọ̀pẹ̀, Ọjọ́ Àìkú');
  });

  it('every weekday and month in order, Sunday / January first', async () => {
    await setLocale('ha');
    const haDays = [0, 1, 2, 3, 4, 5, 6].map((i) => formatDueWeekday(new Date(2026, 11, 6 + i, 12).getTime()));
    expect(haDays).toEqual(['Lah', 'Lit', 'Tal', 'Lar', 'Alh', 'Jum', 'Asa']);
    const haMonths = [...Array(12)].map((_, m) => formatDueMonthDay(new Date(2026, m, 15, 12).getTime(), undefined));
    expect(haMonths).toEqual(['Jan 15', 'Fab 15', 'Mar 15', 'Afi 15', 'May 15', 'Yun 15', 'Yul 15', 'Agu 15', 'Sat 15', 'Okt 15', 'Nuw 15', 'Dis 15']);
    await setLocale('yo');
    const yoDays = [0, 1, 2, 3, 4, 5, 6].map((i) => formatDueWeekday(new Date(2026, 11, 6 + i, 12).getTime()));
    expect(yoDays).toEqual(['Ọjọ́ Àìkú', 'Ọjọ́ Ajé', 'Ọjọ́ Ìsẹ́gun', 'Ọjọ́rú', 'Ọjọ́bọ', 'Ọjọ́ Ẹtì', 'Ọjọ́ Àbámẹ́ta']);
    const yoMonths = [...Array(12)].map((_, m) => formatDueMonthDay(new Date(2026, m, 15, 12).getTime(), undefined));
    expect(yoMonths).toEqual([
      '15 Oṣù Ṣẹ́rẹ́',
      '15 Oṣù Èrèlè',
      '15 Oṣù Ẹrẹ̀nà',
      '15 Oṣù Ìgbé',
      '15 Oṣù Ẹ̀bibi',
      '15 Oṣù Òkúdu',
      '15 Oṣù Agẹmọ',
      '15 Oṣù Ògún',
      '15 Oṣù Owewe',
      '15 Oṣù Ọ̀wàrà',
      '15 Oṣù Bélú',
      '15 Oṣù Ọ̀pẹ̀',
    ]);
  });

  it('year boundary uses the right month', async () => {
    await setLocale('ha');
    expect(formatDueWeekdayDate(thuJan1)).toBe('Alh, Jan 1');
    await setLocale('yo');
    expect(formatDueWeekdayDate(thuJan1)).toBe('1 Oṣù Ṣẹ́rẹ́, Ọjọ́bọ');
  });

  it('English is unchanged: phone locale weekday, month', async () => {
    await setLocale('en');
    expect(formatDueWeekdayDate(fri)).toBe(enWeekdayDate(fri));
    expect(formatDueWeekday(fri)).toBe(new Date(fri).toLocaleDateString(undefined, { weekday: 'short' }));
    expect(formatDueMonthDay(fri, 'en-GB')).toBe('11 Dec');
  });

  it('around the date, the app already has ha / yo phrases (reused, nothing new translated)', () => {
    expect(ha['home.dueToday']).toBe('za a biya yau');
    expect(yo['home.dueToday']).toBe('yóò tó lónìí');
    expect(ha['reports.today']).toBe('Yau');
    expect(yo['reports.today']).toBe('Òní');
    expect(ha['entry.dueTomorrow']).toBe('Gobe');
    expect(yo['entry.dueTomorrow']).toBe('Ọ̀la');
  });
});
