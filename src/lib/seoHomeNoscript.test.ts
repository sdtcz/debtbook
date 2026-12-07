import { describe, expect, it } from 'vitest';
import indexHtml from '../../index.html?raw';
import vercelJson from '../../vercel.json?raw';

// The home page is rendered by JS. Crawlers and link previews that don't run JS
// (and phones with JS off) used to see only the boot splash. The <noscript>
// fallback gives them the promise and links to the free guides.
const body = indexHtml.match(/<body>([\s\S]*)<\/body>/)?.[1] ?? '';
const fallback = body.match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1] ?? '';

describe('home page no-JS fallback', () => {
  it('has a noscript block with a heading, the offline promise and how to fix it', () => {
    expect(fallback).toContain('<h1>BashiBook: free credit book app for your shop</h1>');
    expect(fallback).toContain('works offline once opened');
    expect(fallback).toContain('Free to start.');
    expect(fallback).toContain('needs JavaScript to run');
  });

  it('links to the live guide pages, each served by a rewrite', () => {
    const rewrites = (JSON.parse(vercelJson) as { rewrites: { source: string }[] }).rewrites.map((r) => r.source);
    const hrefs = [...fallback.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual(['/credit-book-format', '/whatsapp-payment-reminder', '/credit-book-app', '/help']);
    for (const h of hrefs) expect(rewrites).toContain(h);
  });

  it('hides the boot splash only when JS is off, and adds no script', () => {
    const head = indexHtml.match(/<head>([\s\S]*)<\/head>/)?.[1] ?? '';
    expect(head).toMatch(/<noscript><style>#boot\{display:none\}/);
    expect(fallback).not.toMatch(/<script|<style/);
    expect(body).toContain('<div id="app"></div>');
    expect(body).toContain('<script type="module" src="/src/main.tsx"></script>');
  });

  it('copy stays country-neutral with no prices or competitor names', () => {
    expect(fallback).not.toMatch(/Nigeria|naira|₦|\$\d|kippa|okcredit|khatabook|vyapar|free forever|Pro\b/i);
  });
});
