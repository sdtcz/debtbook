import { describe, expect, it } from 'vitest';
import help from '../../public/help.html?raw';
import { en } from '../i18n/locales/en';
import { QA_EN } from '../i18n/quickAddStrings';

// /help documents Quick add (shipped Dec 8-9, 873010d) using the exact
// labels the app shows, so the answer can't drift from the UI.
describe('/help: Quick add answer', () => {
  const m = help.match(/<summary>Can I record a credit sale by typing one line\?<\/summary>\s*<p>([\s\S]*?)<\/p>/);
  it('exists in the Customers and credit section', () => {
    expect(m).not.toBeNull();
    const credit = help.slice(help.indexOf('<section id="credit">'), help.indexOf('<section id="remind">'));
    expect(credit).toContain('Can I record a credit sale by typing one line?');
  });
  it('uses the in-app English labels', () => {
    const a = m![1];
    for (const k of ['qa.launch', 'qa.placeholder', 'qa.title', 'qa.customer', 'qa.items', 'qa.save', 'qa.new'] as const) {
      expect(a).toContain(QA_EN[k]);
    }
    expect(a).toContain(QA_EN['qa.amount'].replace(/\s*\(\{\{sym\}\}\)/, ''));
    expect(a).toContain(en['entry.willPayOn']);
  });
});
