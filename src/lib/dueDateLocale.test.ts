import { afterEach, describe, expect, it } from 'vitest';
import { setLocale, t } from '../i18n';
import { formatDueDate, formatDueMonthDay, formatDueWeekday, formatDueWeekdayDate } from './dueDateFormat';
import { dueDateNamesFor } from './dueDateRegistry';
import { ha } from '../i18n/locales/ha';
import { yo } from '../i18n/locales/yo';

// Fri 1 Jan 2027, plus nearby days used for weekday/month tables (local time, as the app uses local dates).
const friJan1 = new Date(2027, 0, 1, 12).getTime();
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

describe('due dates in Hausa / Yoruba (explicit day and month tables)', () => {
  it('tables are registered when the ha / yo language chunk loads', async () => {
    expect(dueDateNamesFor('ha')).toBeUndefined();
    await setLocale('ha');
    expect(dueDateNamesFor('ha')?.weekdays[5]).toBe("Juma'a");
    await setLocale('yo');
    expect(dueDateNamesFor('yo')?.weekdays[5]).toBe('Ẹtì');
  });

  it('fixed date 2027-01-01 (Friday): en unchanged, ha and yo use localized names', async () => {
    expect(new Date(friJan1).getDay()).toBe(5);
    await setLocale('en');
    expect(formatDueWeekdayDate(friJan1)).toBe(enWeekdayDate(friJan1));
    expect(formatDueWeekday(friJan1)).toBe(new Date(friJan1).toLocaleDateString(undefined, { weekday: 'short' }));
    expect(formatDueMonthDay(friJan1, 'en-GB')).toBe('1 Jan');
    expect(formatDueDate(friJan1, 'en-GB')).toBe('1 Jan 2027');

    await setLocale('ha');
    expect(formatDueWeekdayDate(friJan1)).toBe("Juma'a 1 Janairu");
    expect(formatDueWeekday(friJan1)).toBe("Juma'a");
    expect(formatDueMonthDay(friJan1, undefined)).toBe('1 Janairu');
    expect(formatDueDate(friJan1, undefined)).toBe('1 Janairu 2027');
    expect(t('home.chipPaysOn', { day: formatDueWeekdayDate(friJan1) })).toBe("Za a biya Juma'a 1 Janairu");

    await setLocale('yo');
    expect(formatDueWeekdayDate(friJan1)).toBe('Ẹtì 1 Jánúárì');
    expect(formatDueWeekday(friJan1)).toBe('Ẹtì');
    expect(formatDueMonthDay(friJan1, undefined)).toBe('1 Jánúárì');
    expect(formatDueDate(friJan1, undefined)).toBe('1 Jánúárì 2027');
    expect(t('home.chipPaysOn', { day: formatDueWeekdayDate(friJan1) })).toBe('Yóò san ní Ẹtì 1 Jánúárì');
  });

  it('Hausa: weekday + day + month ("Pays on …" preview, quick-add confirm sheet)', async () => {
    await setLocale('ha');
    expect(formatDueWeekdayDate(fri)).toBe('Juma\'a 11 Disamba');
    expect(t('home.chipPaysOn', { day: formatDueWeekdayDate(fri) })).toBe("Za a biya Juma'a 11 Disamba");
  });

  it('Yoruba: weekday + day + month, with exact diacritics', async () => {
    await setLocale('yo');
    expect(formatDueWeekdayDate(fri)).toBe('Ẹtì 11 Dìsẹ́mbà');
    expect(t('home.chipPaysOn', { day: formatDueWeekdayDate(fri) })).toBe('Yóò san ní Ẹtì 11 Dìsẹ́mbà');
  });

  it('weekday-only chip (quick add)', async () => {
    await setLocale('ha');
    expect(formatDueWeekday(fri)).toBe("Juma'a");
    await setLocale('yo');
    expect(formatDueWeekday(fri)).toBe('Ẹtì');
  });

  it('Home row "will pay …" day + month', async () => {
    await setLocale('ha');
    expect(formatDueMonthDay(fri, undefined)).toBe('11 Disamba');
    await setLocale('yo');
    expect(formatDueMonthDay(fri, undefined)).toBe('11 Dìsẹ́mbà');
  });

  it('today / tomorrow edge: the date itself is always the weekday + date, never a relative word', async () => {
    await setLocale('ha');
    expect(formatDueWeekdayDate(sat)).toBe('Asabar 12 Disamba');
    expect(formatDueWeekdayDate(sun)).toBe('Lahadi 13 Disamba');
    await setLocale('yo');
    expect(formatDueWeekdayDate(sat)).toBe('Àbámẹ́ta 12 Dìsẹ́mbà');
    expect(formatDueWeekdayDate(sun)).toBe('Àìkú 13 Dìsẹ́mbà');
  });

  it('every weekday and month in order, Sunday / January first', async () => {
    await setLocale('ha');
    const haDays = [0, 1, 2, 3, 4, 5, 6].map((i) => formatDueWeekday(new Date(2026, 11, 6 + i, 12).getTime()));
    expect(haDays).toEqual(['Lahadi', 'Litinin', 'Talata', 'Laraba', 'Alhamis', "Juma'a", 'Asabar']);
    const haMonths = [...Array(12)].map((_, m) => formatDueMonthDay(new Date(2026, m, 15, 12).getTime(), undefined));
    expect(haMonths).toEqual([
      '15 Janairu',
      '15 Faburairu',
      '15 Maris',
      '15 Afirilu',
      '15 Mayu',
      '15 Yuni',
      '15 Yuli',
      '15 Agusta',
      '15 Satumba',
      '15 Oktoba',
      '15 Nuwamba',
      '15 Disamba',
    ]);
    await setLocale('yo');
    const yoDays = [0, 1, 2, 3, 4, 5, 6].map((i) => formatDueWeekday(new Date(2026, 11, 6 + i, 12).getTime()));
    expect(yoDays).toEqual(['Àìkú', 'Ajé', 'Ìṣẹ́gun', 'Ọjọ́rú', 'Ọjọ́bọ̀', 'Ẹtì', 'Àbámẹ́ta']);
    const yoMonths = [...Array(12)].map((_, m) => formatDueMonthDay(new Date(2026, m, 15, 12).getTime(), undefined));
    expect(yoMonths).toEqual([
      '15 Jánúárì',
      '15 Fẹ́búárì',
      '15 Máàṣì',
      '15 Épírì',
      '15 Méè',
      '15 Júùnù',
      '15 Júláì',
      '15 Ọ́ọ́gọ́sì',
      '15 Sẹ́ptẹ́mbà',
      '15 Ọ́kítóbà',
      '15 Nòfẹ́mbà',
      '15 Dìsẹ́mbà',
    ]);
  });

  it('year boundary uses the right month', async () => {
    await setLocale('ha');
    expect(formatDueWeekdayDate(thuJan1)).toBe('Alhamis 1 Janairu');
    await setLocale('yo');
    expect(formatDueWeekdayDate(thuJan1)).toBe('Ọjọ́bọ̀ 1 Jánúárì');
  });

  it('English is unchanged: phone locale weekday, month', async () => {
    await setLocale('en');
    expect(formatDueWeekdayDate(fri)).toBe(enWeekdayDate(fri));
    expect(formatDueWeekday(fri)).toBe(new Date(fri).toLocaleDateString(undefined, { weekday: 'short' }));
    expect(formatDueMonthDay(fri, 'en-GB')).toBe('11 Dec');
    expect(formatDueDate(fri, 'en-GB')).toBe('11 Dec 2026');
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
