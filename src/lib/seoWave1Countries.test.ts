import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PUBLIC_APP_URL as B } from '../config';
import base from '../../public/credit-book-app.html?raw';
import ng from '../../public/ng/credit-book-app.html?raw';
import gh from '../../public/gh/credit-book-app.html?raw';
import sl from '../../public/sl/credit-book-app.html?raw';
import lr from '../../public/lr/credit-book-app.html?raw';
import gm from '../../public/gm/credit-book-app.html?raw';
import sitemap from '../../public/sitemap.xml?raw';
import vercelJson from '../../vercel.json?raw';
import viteConfig from '../../vite.config.ts?raw';
import { currencyForCountry } from './currency';
import { currencySymbol, setCurrency } from './money';
import { normalizeWhatsAppDigits } from './phone';
import { QA_EN } from '../i18n/quickAddStrings';
import { en } from '../i18n/locales/en';

// Wave 1 (Dec 2026): neutral-English country pages for Ghana, Sierra Leone, Liberia and The Gambia.
// They are modelled on /credit-book-app: same promise, same free features, same inline scripts
// (so the CSP hashes in vercel.json still cover them), no Pidgin, no Hausa/Yoruba sections.
type Wave = { k: string; name: string; cc: string; cur: string; sym: string; html: string; local: string; dial: string };
const WAVE: Wave[] = [
  { k: 'gh', name: 'Ghana', cc: 'GH', cur: 'GHS', sym: 'GH₵', html: gh, local: '024 412 3456', dial: '233' },
  { k: 'sl', name: 'Sierra Leone', cc: 'SL', cur: 'SLE', sym: 'Le', html: sl, local: '076 123 456', dial: '232' },
  { k: 'lr', name: 'Liberia', cc: 'LR', cur: 'LRD', sym: 'L$', html: lr, local: '0770 123 456', dial: '231' },
  { k: 'gm', name: 'The Gambia', cc: 'GM', cur: 'GMD', sym: 'D', html: gm, local: '301 2345', dial: '220' },
];

const ALTERNATES = [
  ['x-default', `${B}/credit-book-app`],
  ['en', `${B}/credit-book-app`],
  ['en-NG', `${B}/ng/credit-book-app`],
  ['en-GH', `${B}/gh/credit-book-app`],
  ['en-SL', `${B}/sl/credit-book-app`],
  ['en-LR', `${B}/lr/credit-book-app`],
  ['en-GM', `${B}/gm/credit-book-app`],
  ['en-KE', `${B}/ke/credit-book-app`],
  ['en-UG', `${B}/ug/credit-book-app`],
  ['ha', `${B}/ha/credit-book-app`],
  ['yo', `${B}/yo/credit-book-app`],
];

const alternates = (html: string) => [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]);
const scripts = (html: string) => [...html.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const jsonLd = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const section = (html: string, id: string) => {
  const i = html.indexOf(`<section id="${id}"`);
  expect(i).toBeGreaterThan(-1);
  return html.slice(i, html.indexOf('</section>', i));
};

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  };
});
afterEach(() => setCurrency('NGN'));

describe.each(WAVE)('/$k/credit-book-app ($name)', (w) => {
  const html = w.html;
  const url = `${B}/${w.k}/credit-book-app`;

  it('is self-canonical with its own og:url, title, description and html lang', () => {
    expect(html).toContain(`<html lang="en-${w.cc}">`);
    expect(html).toContain(`<link rel="canonical" href="${url}">`);
    expect(html).toContain(`<meta property="og:url" content="${url}">`);
    expect(html).toMatch(new RegExp(`<title>[^<]*shops in ${w.name}[^<]*</title>`));
    expect(html).toMatch(/<meta name="description" content="[^"]{50,160}">/);
    expect(html).toContain(`<meta name="description" content="BashiBook is a free credit book app for shops in ${w.name}.`);
    expect(html).toContain('<meta name="robots" content="index,follow">');
    expect(html).toContain('<meta property="og:image" content="https://bashibook.app/og-image-v2.png">'); // never the Pidgin image
    expect(html).not.toContain('og-image-ng');
  });

  it('lists the same reciprocal hreflang alternates as every other credit book page', () => {
    expect(alternates(html)).toEqual(ALTERNATES);
  });

  it('is plain neutral English: no Pidgin, no Nigeria wording, no Hausa/Yoruba sections or language switcher', () => {
    expect(html).not.toMatch(/Nigeria|Pidgin|pcm|Naija|naira|₦|Kippa/i);
    expect(html).not.toMatch(/\bdey\b|\bwey\b|\bna\b|\bdon\b|\bam\b.*\bgo\b/);
    expect([...html.matchAll(/ lang="([^"]+)"/g)].map((m) => m[1]).filter((l) => !l.startsWith('en'))).toEqual([]);
    expect(html).not.toContain('<nav aria-label="Language">');
    expect(html).not.toMatch(/id="(ha|yo|pcm)"/);
    expect(html).not.toMatch(/[ɓɗƙẹọṣ]|ŋ/); // no Hausa/Yoruba letters
  });

  it('names the country and its currency, and says what BashiBook really does for them', () => {
    const eng = section(html, 'en');
    expect(html).toContain(`<h1>Free credit book app for shops in ${w.name}</h1>`);
    expect(eng).toContain(w.sym);
    expect(eng).toContain(`+${w.dial}`);
    expect(eng).toContain(w.local);
    // The same promise line as the other guide pages, shown once.
    const LINE = 'Your book stays on your phone, works offline once opened, free.';
    expect(html.slice(html.indexOf('<body')).split(LINE).length - 1).toBe(1);
  });

  it('keeps the Quick add and pay-day features with the exact in-app labels', () => {
    const eng = section(html, 'en');
    expect(eng).toContain(QA_EN['qa.launch']);
    expect(eng).toContain(QA_EN['qa.placeholder']);
    expect(eng).toContain(en['entry.willPayOn']);
    expect(eng).toContain('DUE TODAY');
    expect(eng).toContain('href="/help"');
    expect(eng).toContain('href="/whatsapp-payment-reminder"');
    expect(html).toContain('$1.99/month or $15/year'); // same honest price line as /credit-book-app
    expect(html).toContain('Works offline once opened');
  });

  it('the page example matches what the app does: currency symbol and WhatsApp digits', () => {
    expect(currencyForCountry(w.cc)).toBe(w.cur);
    setCurrency(w.cur);
    expect(currencySymbol()).toBe(w.sym);
    const digits = normalizeWhatsAppDigits(w.local);
    expect(digits).toMatch(new RegExp(`^${w.dial}\\d{7,}$`));
    const national = w.local.replace(/\D/g, '').replace(/^0/, '');
    expect(digits).toBe(w.dial + national);
  });

  it('has valid JSON-LD: app, breadcrumb to its canonical URL, and FAQ text identical to the visible answers', () => {
    const blocks = jsonLd(html);
    expect(blocks.map((b) => b['@type']).sort()).toEqual(['BreadcrumbList', 'FAQPage', 'SoftwareApplication']);
    const bc = blocks.find((b) => b['@type'] === 'BreadcrumbList');
    expect(bc.itemListElement[1]).toEqual({ '@type': 'ListItem', position: 2, name: `Credit book app for shops in ${w.name}`, item: url });
    const faq = blocks.find((b) => b['@type'] === 'FAQPage');
    expect(faq.mainEntity.length).toBe(6);
    const visible = section(html, 'faq');
    for (const q of faq.mainEntity) {
      expect(visible).toContain(`<h3>${q.name}</h3>`);
      expect(visible).toContain(`<p>${q.acceptedAnswer.text}</p>`);
    }
    for (const b of jsonLd(html)) expect(JSON.stringify(b)).not.toContain('</');
  });

  it('tags app links src=cb-<code>, keeps the ?src passthrough, and has a WhatsApp share link back to this page', () => {
    const ctas = html.match(/<a class="cta" href="[^"]+">/g) || [];
    expect(ctas.length).toBe(2); // header pill + the English section button
    for (const a of ctas) expect(a).toContain(`href="/?app=1&amp;src=cb-${w.k}"`);
    const share = [...html.matchAll(/<a class="share" href="https:\/\/wa\.me\/\?text=([^"]+)"/g)];
    expect(share).toHaveLength(1);
    const text = decodeURIComponent(share[0][1]);
    expect(text).toContain(`${B}/${w.k}/credit-book-app?src=cb-${w.k}-share`);
    expect(text).toContain(`shops in ${w.name}`);
    const code = scripts(html)[0];
    const links = [{ href: `/?app=1&src=cb-${w.k}`, getAttribute() { return this.href; }, setAttribute(_: string, v: string) { this.href = v; } }];
    new Function('location', 'document', code)({ search: '?src=Radio' }, { querySelectorAll: () => links });
    expect(links[0].href).toBe('/?app=1&src=cb-radio');
  });

  it('header has the home link and the 44px Start free pill like the other guide pages', () => {
    const header = html.slice(html.indexOf('<header>'), html.indexOf('</header>'));
    expect(header).toContain(`<div class="bar"><a class="brand" href="/">BashiBook</a><a class="cta" href="/?app=1&amp;src=cb-${w.k}">Start free</a></div>`);
    expect(html).toContain('header .cta{min-height:44px;');
    expect(html).toContain('header>*{max-width:692px;margin-left:auto;margin-right:auto}');
  });

  it('inline scripts are byte-identical to /credit-book-app, so the CSP script hashes already cover them', () => {
    expect(scripts(html)).toEqual(scripts(base));
    expect(scripts(html)).toHaveLength(2);
  });

  it('is in the sitemap with lastmod 2026-12-11, served before the app root, cached like the other pages, and never shelled by the PWA', () => {
    expect(sitemap).toContain(`<url><loc>${url}</loc><lastmod>2026-12-11</lastmod>`);
    const v = JSON.parse(vercelJson) as {
      rewrites: { source: string; destination: string }[];
      headers: { source: string; headers: { key: string; value: string }[] }[];
    };
    const i = v.rewrites.findIndex((r) => r.source === `/${w.k}/credit-book-app` && r.destination === `/${w.k}/credit-book-app.html`);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(i).toBeLessThan(v.rewrites.findIndex((r) => r.source === '/'));
    const h = v.headers.find((x) => x.source === `/${w.k}/credit-book-app`);
    expect(h?.headers).toEqual([{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }]);
    expect(viteConfig).toContain(`'**/${w.k}/*.html'`);
  });

  it('links to the other three Wave 1 pages and the all-countries page, and not to Kippa', () => {
    const footer = html.slice(html.indexOf('<footer>'));
    for (const o of WAVE.filter((x) => x.k !== w.k)) expect(footer).toContain(`href="/${o.k}/credit-book-app" hreflang="en-${o.cc}"`);
    expect(footer).not.toContain(`href="/${w.k}/credit-book-app"`);
    expect(footer).toContain('<a href="/credit-book-app" hreflang="en">All countries</a>');
    expect(footer).not.toMatch(/kippa/i);
  });
});

describe('Wave 1 wiring shared by all four pages', () => {
  it('/credit-book-app and /ng/credit-book-app list the same hreflang set and the neutral page links the four countries', () => {
    expect(alternates(base)).toEqual(ALTERNATES);
    expect(alternates(ng)).toEqual(ALTERNATES);
    for (const w of WAVE) expect(base).toContain(`<a href="/${w.k}/credit-book-app" hreflang="en-${w.cc}">`);
  });

  it('the neutral page still never says Nigeria, and no Wave 1 page appears in the Nigeria-only pages', () => {
    expect(base).not.toMatch(/nigeria/i);
    for (const w of WAVE) expect(ng).not.toContain(`href="/${w.k}/credit-book-app"`);
  });

  it('sitemap lists the four new pages exactly once each', () => {
    for (const w of WAVE) expect(sitemap.split(`<loc>${B}/${w.k}/credit-book-app</loc>`).length - 1).toBe(1);
  });

  it('the PWA fallback denylist covers the four country folders', () => {
    const m = viteConfig.match(/navigateFallbackDenylist: \[(.*)\],/)![1];
    expect(m).toContain('/^\\/(gh|sl|lr|gm|ha|yo|ke|ug)\\//');
    const re = /^\/(gh|sl|lr|gm|ha|yo|ke|ug)\//;
    for (const p of ['/gh/credit-book-app', '/sl/credit-book-app', '/lr/credit-book-app', '/gm/credit-book-app']) expect(re.test(p)).toBe(true);
    expect(re.test('/credit-book-app')).toBe(false);
  });

  it('no Stripe, pricing or checkout file is touched by the pages: they only repeat the existing price line', () => {
    for (const w of WAVE) expect(w.html).not.toMatch(/checkout|stripe|₦|NGN/i);
  });
});
