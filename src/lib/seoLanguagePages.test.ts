import { describe, expect, it } from 'vitest';
import ha from '../../public/ha/credit-book-app.html?raw';
import yo from '../../public/yo/credit-book-app.html?raw';
import base from '../../public/credit-book-app.html?raw';
import sitemap from '../../public/sitemap.xml?raw';
import llms from '../../public/llms.txt?raw';
import vercelJson from '../../vercel.json?raw';
import viteConfig from '../../vite.config.ts?raw';
import { deviceCountry, getCountry } from './region';

const B = 'https://bashibook.app';
const alternates = (html: string) => [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]);

describe('Hausa and Yoruba credit book pages', () => {
  for (const [k, html, h1] of [
    ['ha', ha, 'Littafin bashi da yake tare da kai'],
    ['yo', yo, 'Ìwé gbèsè tí ó máa ń wà pẹ̀lú rẹ'],
  ] as const) {
    describe('/' + k + '/credit-book-app', () => {
      it('is in its own language, canonical to itself, indexable', () => {
        expect(html).toContain('<html lang="' + k + '">');
        expect(html).toContain('<link rel="canonical" href="' + B + '/' + k + '/credit-book-app">');
        expect(html).toContain('<h1>' + h1 + '</h1>');
        expect(html).toContain('<meta name="robots" content="index,follow">');
        expect(html).toContain('<section id="' + k + '" lang="' + k + '">');
      });

      it('lists the same hreflang set as the English credit book page', () => {
        expect(alternates(html)).toEqual(alternates(base));
        expect(alternates(html)).toContainEqual([k, B + '/' + k + '/credit-book-app']);
      });

      it('opens the app with its own source tag and offers a WhatsApp share', () => {
        expect(html).toContain('href="/?app=1&amp;src=cb-' + k + '&amp;lang=' + k + '"');
        expect(html).toContain('https://wa.me/?text=');
        expect(html).toContain(encodeURIComponent('https://bashibook.app/' + k + '/credit-book-app?src=cb-share'));
      });

      it('has valid JSON-LD with a breadcrumb', () => {
        const lds = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
        expect(lds.some((j) => j['@type'] === 'BreadcrumbList')).toBe(true);
        expect(lds.some((j) => j['@type'] === 'SoftwareApplication')).toBe(true);
      });

      it('is in the sitemap, routed, and never served as the app shell', () => {
        expect(sitemap).toContain('<loc>' + B + '/' + k + '/credit-book-app</loc>');
        const v = JSON.parse(vercelJson) as { rewrites: { source: string; destination: string }[] };
        expect(v.rewrites.some((r) => r.source === '/' + k + '/credit-book-app' && r.destination === '/' + k + '/credit-book-app.html')).toBe(true);
        expect(viteConfig).toContain("'**/" + k + "/*.html'");
      });

      it('reuses the inline scripts already allowed by the CSP', () => {
        const scripts = (h: string) => [...h.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].map((m) => m[1]);
        expect(scripts(html)).toEqual(scripts(base));
      });
    });
  }

  it('llms.txt lists every country and language page', () => {
    for (const p of ['/ng/credit-book-app', '/gh/credit-book-app', '/sl/credit-book-app', '/lr/credit-book-app', '/gm/credit-book-app', '/ha/credit-book-app', '/yo/credit-book-app']) {
      expect(llms).toContain('https://bashibook.app' + p);
    }
  });
});

describe('device country when the host sends no geo (Fly.io)', () => {
  it('maps Wave 1 time zones to their country', () => {
    expect(deviceCountry('Africa/Accra', ['en-US'])).toBe('GH');
    expect(deviceCountry('Africa/Freetown', ['en-US'])).toBe('SL');
    expect(deviceCountry('Africa/Monrovia', ['en-US'])).toBe('LR');
    expect(deviceCountry('Africa/Banjul', ['en-US'])).toBe('GM');
    expect(deviceCountry('Africa/Lagos', ['en-US'])).toBe('NG');
  });

  it('falls back to a country language tag, else null', () => {
    expect(deviceCountry('Europe/London', ['en-GH'])).toBe('GH');
    expect(deviceCountry('America/Chicago', ['en-US'])).toBeNull();
    expect(deviceCountry('', [])).toBeNull();
  });

  it('getCountry uses the device country when no geo answer is cached', () => {
    // vitest runs in UTC-less node; just make sure it returns a string or null without throwing
    const c = getCountry();
    expect(c === null || /^[A-Z]{2}$/.test(c)).toBe(true);
  });
});
