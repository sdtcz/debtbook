import { describe, expect, it } from 'vitest';
import help from '../../public/help.html?raw';
import { en } from '../i18n/locales/en';

// /help documents the 'Will pay on' date (shipped Nov 26-30) using the exact
// labels the app shows, so the answer can't drift from the UI.
describe('/help: Will pay on answer', () => {
  const m = help.match(/<summary>Can I write down when a customer will pay\?<\/summary>\s*<p>([\s\S]*?)<\/p>/);
  it('exists in the Customers and credit section', () => {
    expect(m).not.toBeNull();
    const credit = help.slice(help.indexOf('<section id="credit">'), help.indexOf('<section id="remind">'));
    expect(credit).toContain('Can I write down when a customer will pay?');
  });
  it('uses the in-app English labels', () => {
    const a = m![1];
    for (const k of ['entry.willPayOn', 'entry.dueTomorrow', 'entry.dueIn3Days', 'entry.dueInWeek', 'entry.duePickDate'] as const) {
      expect(a).toContain(en[k]);
    }
    expect(a).toContain(en['home.dueToday'].toUpperCase());
    expect(a).toContain(en['home.datePassed'].toUpperCase());
  });
});
