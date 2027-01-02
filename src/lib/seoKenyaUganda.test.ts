import { describe, expect, it } from 'vitest';
import ke from '../../public/ke/credit-book-app.html?raw';
import ug from '../../public/ug/credit-book-app.html?raw';
import base from '../../public/credit-book-app.html?raw';
import sitemap from '../../public/sitemap.xml?raw';
import llms from '../../public/llms.txt?raw';
import vercelJson from '../../vercel.json?raw';
import viteConfig from '../../vite.config.ts?raw';
import { deviceCountry } from './region';
import { defaultCurrency } from './currency';
import { dialCode, normalizeWhatsAppDigits } from './phone';

const B = 'https://bashibook.app';
const alternates = (html: string) => [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]);
const visible = (html: string) => html.slice(html.indexOf('<section id="faq"'));

describe('Kenya and Uganda credit book pages', () => {
  for (const [k, html, cc, name] of [
    ['ke', ke, 'KE', 'Kenya'],
    ['ug', ug, 'UG', 'Uganda'],
  ] as const) {
    describe('/' + k + '/credit-book-app', () => {
      it('is neutral English for its country, canonical, indexable, on bashibook.app only', () => {
        expect(html).toContain('<html lang="en-' + cc + '">');
        expect(html).toContain('<link rel="canonical" href="' + B + '/' + k + '/credit-book-app">');
        expect(html).toContain('<h1>Free credit book app for shops in ' + name + '</h1>');
        expect(html).toContain('<meta name="robots" content="index,follow">');
        expect(html).toContain('src=cb-' + k);
        expect(html).not.toContain('debtbook-neon');
        expect(html).not.toContain('\u2014');
        expect(html).not.toContain('<nav aria-label="Language">');
        expect(html).not.toMatch(/kippa/i);
      });

      it('lists the same hreflang set as the other credit book pages, including en-KE and en-UG', () => {
        expect(alternates(html)).toEqual(alternates(base));
        expect(alternates(html)).toContainEqual(['en-KE', B + '/ke/credit-book-app']);
        expect(alternates(html)).toContainEqual(['en-UG', B + '/ug/credit-book-app']);
      });

      it('FAQ JSON-LD matches the visible FAQ word for word', () => {
        const ld = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1])).find((j) => j['@type'] === 'FAQPage');
        const faq = visible(html);
        expect(ld.mainEntity.length).toBeGreaterThanOrEqual(8);
        for (const q of ld.mainEntity) {
          expect(faq).toContain('<h3>' + q.name + '</h3>');
          expect(faq).toContain('<p>' + q.acceptedAnswer.text + '</p>');
        }
      });

      it('is in the sitemap and llms.txt, routed, and kept out of the PWA precache', () => {
        expect(sitemap).toContain('<loc>' + B + '/' + k + '/credit-book-app</loc>');
        expect(llms).toContain(B + '/' + k + '/credit-book-app');
        const v = JSON.parse(vercelJson) as { rewrites: { source: string; destination: string }[]; redirects: { source: string; destination: string }[] };
        expect(v.rewrites.some((r) => r.source === '/' + k + '/credit-book-app' && r.destination === '/' + k + '/credit-book-app.html')).toBe(true);
        expect(v.redirects.some((r) => r.source === '/' + cc && r.destination === '/' + k + '/credit-book-app')).toBe(true);
        expect(viteConfig).toContain("'**/" + k + "/*.html'");
      });
    });
  }

  it('Kenya page says a new shop starts in KSh; Uganda page offers USh', () => {
    expect(ke).toContain('A new shop in Kenya starts in Kenyan shillings (KSh).');
    expect(ug).toContain('Choose Uganda shillings (USh) in Setup or Settings.');
  });
});

describe('Kenya and Uganda defaults on Fly (no geo header)', () => {
  it('time zone or language names the country', () => {
    expect(deviceCountry('Africa/Nairobi', ['en-US'])).toBe('KE');
    expect(deviceCountry('Africa/Kampala', ['en-US'])).toBe('UG');
    expect(deviceCountry('Europe/London', ['en-KE'])).toBe('KE');
    expect(deviceCountry('Europe/London', ['en-UG'])).toBe('UG');
  });

  it('a new shop starts in KES in Kenya and UGX in Uganda', () => {
    expect(defaultCurrency(false, ['en-US'], 'KE')).toBe('KES');
    expect(defaultCurrency(false, ['en-US'], 'UG')).toBe('UGX');
  });

  it('local numbers get +254 and +256 on the WhatsApp link', () => {
    expect(normalizeWhatsAppDigits('0712 345678', dialCode('KE'))).toBe('254712345678');
    expect(normalizeWhatsAppDigits('0772 123456', dialCode('UG'))).toBe('256772123456');
  });
});
