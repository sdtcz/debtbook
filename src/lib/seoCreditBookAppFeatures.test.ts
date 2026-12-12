import { describe, expect, it } from 'vitest';
import cb from '../../public/credit-book-app.html?raw';
import cbNg from '../../public/ng/credit-book-app.html?raw';
import gh from '../../public/gh/credit-book-app.html?raw';
import sl from '../../public/sl/credit-book-app.html?raw';
import lr from '../../public/lr/credit-book-app.html?raw';
import gm from '../../public/gm/credit-book-app.html?raw';
import sitemap from '../../public/sitemap.xml?raw';
import { en } from '../i18n/locales/en';
import { QA_EN } from '../i18n/quickAddStrings';

// The credit book app pages (global + Nigeria) list Quick add and the
// Will pay on / DUE TODAY pay-day flow in their English section, using the
// exact in-app labels. Pidgin, Hausa and Yoruba sections are left untouched
// until a native speaker writes them.
function section(html: string, id: string): string {
  const i = html.indexOf(`<section id="${id}"`);
  expect(i).toBeGreaterThan(-1);
  return html.slice(i, html.indexOf('</section>', i));
}

describe.each([
  ['/credit-book-app', cb, 'https://bashibook.app/credit-book-app'],
  ['/ng/credit-book-app', cbNg, 'https://bashibook.app/ng/credit-book-app'],
  ['/gh/credit-book-app', gh, 'https://bashibook.app/gh/credit-book-app'],
  ['/sl/credit-book-app', sl, 'https://bashibook.app/sl/credit-book-app'],
  ['/lr/credit-book-app', lr, 'https://bashibook.app/lr/credit-book-app'],
  ['/gm/credit-book-app', gm, 'https://bashibook.app/gm/credit-book-app'],
])('%s: Quick add and pay day', (_name, html, loc) => {
  const eng = section(html, 'en');
  it('names Quick add with the in-app example line', () => {
    expect(eng).toContain(QA_EN['qa.launch']);
    expect(eng).toContain(QA_EN['qa.placeholder']);
    expect(eng).toContain('href="/help"');
  });
  it('names the Will pay on / DUE TODAY flow and links the pay-day message', () => {
    expect(eng).toContain(en['entry.willPayOn']);
    expect(eng).toContain('DUE TODAY');
    expect(eng).toContain('href="/whatsapp-payment-reminder"');
  });
  it('leaves the other language sections unchanged', () => {
    for (const id of ['pcm', 'ha', 'yo']) {
      if (!html.includes(`<section id="${id}"`)) continue;
      const s = section(html, id);
      expect(s).not.toContain('Quick add');
      expect(s).not.toContain('DUE TODAY');
    }
  });
  it('has an updated sitemap lastmod', () => {
    expect(sitemap).toContain(`<loc>${loc}</loc><lastmod>2026-12-11</lastmod>`);
  });
});
