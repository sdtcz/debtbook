import { describe, expect, it } from 'vitest';
import html from '../../public/whatsapp-payment-reminder.html?raw';
import sitemap from '../../public/sitemap.xml?raw';
import { en } from '../i18n/locales/en';

// /whatsapp-payment-reminder has a pay-day template that is the app's own
// 'due today' reminder (remind.dueToday) with [brackets], and points to the
// in-app 'Will pay on' / DUE TODAY labels, so the guide can't drift from the app.
describe('/whatsapp-payment-reminder: pay-day template', () => {
  const enSection = html.split('<section id="ha"')[0];
  const card = enSection.match(
    /<div class="tpl">\s*<h3>2\. On the day they promised to pay<\/h3>\s*<p class="msg">([^<]+)<\/p>\s*<a class="wa" href="([^"]+)"/,
  );

  it('is the second English template and equals the app due-today reminder', () => {
    expect(card).not.toBeNull();
    const fromApp = en['remind.dueToday']
      .replace('{{customer}}', '[Name]')
      .replace('{{shop}}', '[Shop]')
      .replace('{{amount}}', '[amount]');
    expect(card![1]).toBe(fromApp);
    expect(decodeURIComponent(card![2].slice('https://wa.me/?text='.length))).toBe(fromApp);
  });

  it('templates are numbered 1-5 in order', () => {
    const nums = [...enSection.matchAll(/<div class="tpl">\s*<h3>(\d)\. /g)].map((m) => Number(m[1]));
    expect(nums).toEqual([1, 2, 3, 4, 5]);
  });

  it('uses the in-app labels and keeps the FAQ JSON-LD word for word', () => {
    expect(enSection).toContain(`(${en['entry.willPayOn']})`);
    expect(enSection).toContain(en['home.dueToday'].toUpperCase());
    const faqLd = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
      .map((m) => JSON.parse(m[1]))
      .find((b) => b['@type'] === 'FAQPage');
    const q = faqLd.mainEntity.find((e: { name: string }) => e.name === 'What should I send on the day a customer promised to pay?');
    expect(q).toBeTruthy();
    expect(html).toContain(`<h3>${q.name}</h3>\n    <p>${q.acceptedAnswer.text}</p>`);
    expect(q.acceptedAnswer.text).toContain(en['entry.willPayOn']);
    expect(q.acceptedAnswer.text).toContain(en['home.dueToday'].toUpperCase());
    // HTML order matches JSON-LD order
    const h3s = [...html.split('<section id="faq"')[1].matchAll(/<h3>([^<]+)<\/h3>/g)].map((m) => m[1]);
    expect(h3s).toEqual(faqLd.mainEntity.map((e: { name: string }) => e.name));
  });

  it('adds no Hausa/Yoruba copy and bumps the sitemap lastmod', () => {
    for (const lang of ['ha', 'yo']) {
      const sec = html.split(`<section id="${lang}"`)[1].split('</section>')[0];
      expect(sec).not.toMatch(/due today|Will pay on|DUE TODAY/);
    }
    expect(sitemap).toMatch(/whatsapp-payment-reminder<\/loc><lastmod>2026-12-03<\/lastmod>/);
  });
});
