import { describe, expect, it } from 'vitest';
import html from '../../public/credit-book-format.html?raw';
import sitemap from '../../public/sitemap.xml?raw';
import { en } from '../i18n/locales/en';

// /credit-book-format teaches writing down the pay day on paper and maps it to the
// app's 'Will pay on' chips and DUE TODAY badge, using the exact in-app English labels.
describe('/credit-book-format: pay day', () => {
  const format = html.split('<section id="format">')[1].split('</section>')[0];
  const app = html.split('<section id="app">')[1].split('</section>')[0];

  it('the format section has a pay-day tip linking to the pay-day reminder guide', () => {
    expect(format).toContain('<h3>Write down the pay day</h3>');
    expect(format).toContain('<a href="/whatsapp-payment-reminder">A message for the day they promised to pay</a>');
  });

  it('the app list uses the in-app labels word for word', () => {
    const labels = ['entry.dueTomorrow', 'entry.dueIn3Days', 'entry.dueInWeek', 'entry.duePickDate'] as const;
    expect(app).toContain(`<li><b>${en['entry.willPayOn']}</b>: pick the pay day when you record credit (${labels
      .slice(0, 3).map((k) => en[k]).join(', ')} or ${en[labels[3]]}).`);
    expect(app).toContain(`<b>${en['home.dueToday'].toUpperCase()}</b>`);
  });

  it('FAQ pay-day answer matches its JSON-LD, uses app labels, and keeps HTML/JSON-LD order', () => {
    const faqLd = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
      .map((m) => JSON.parse(m[1]))
      .find((b) => b['@type'] === 'FAQPage');
    const q = faqLd.mainEntity.find((e: { name: string }) => e.name === 'Should I write down when a customer will pay?');
    expect(q).toBeTruthy();
    expect(html).toContain(`<h3>${q.name}</h3>\n    <p>${q.acceptedAnswer.text}</p>`);
    expect(q.acceptedAnswer.text).toContain(en['entry.willPayOn']);
    expect(q.acceptedAnswer.text).toContain(en['home.dueToday'].toUpperCase());
    const h3s = [...html.split('<section id="faq">')[1].matchAll(/<h3>([^<]+)<\/h3>/g)].map((m) => m[1]);
    expect(h3s).toEqual(faqLd.mainEntity.map((e: { name: string }) => e.name));
  });

  it('stays English-only with no prices, and bumps the sitemap lastmod', () => {
    const words = html.split('<section id="words">')[1].split('</section>')[0];
    expect(words).not.toMatch(/pay day|Will pay on|DUE TODAY/i);
    expect(html).not.toMatch(/₦|\$\d|NGN|per month|\/mo\b/);
    expect(sitemap).toMatch(/credit-book-format<\/loc><lastmod>2026-12-04<\/lastmod>/);
  });
});
