import { describe, expect, it } from 'vitest';
type Fs = { readFileSync(p: string, enc: string): string };
const { readFileSync } = (await import(/* @vite-ignore */ 'node:' + 'fs')) as Fs;

const landing = readFileSync('src/pages/LandingPage.tsx', 'utf8');
const lpCss = readFileSync('src/styles/landing.css', 'utf8');
const en = readFileSync('src/i18n/locales/en.ts', 'utf8');

/** Dec 9 2026 weekly scan: desktop landing phone mock shows the Will pay on / DUE TODAY language the
 *  390 phone intro already shows (Figma Bro mockup, Dec 2), and no row is cut off inside the phone. */
describe('desktop landing hero: Pays on / DUE TODAY', () => {
  it('Sam row has a "Pays on Fri" chip, Ama has a DUE TODAY badge, Tom says "Pays on Mon"', () => {
    expect(landing).toMatch(/<i class="lp-pays">Pays on Fri<\/i>/);
    expect(landing).toMatch(/Ama <i class="lp-due">Due today<\/i>/);
    expect(landing).toContain('<small>Pays on Mon</small>');
    expect(landing).toContain('<em>3 customers · 1 due today</em>');
  });
  it('no "Owes for N days" left in the hero rows', () => {
    expect(landing).not.toMatch(/Owes for \d+ days/);
  });
  it('uses the in-app English chip label ("Pays on {{day}}")', () => {
    expect(en).toContain("'home.chipPaysOn': 'Pays on {{day}}'");
  });
  it('chip tokens match the 390 intro .phone-pays (primary-soft / ink); DUE TODAY is amber, not red', () => {
    expect(lpCss).toMatch(/\.lp-pays\{[^}]*background:#ccfbf1;color:var\(--ink\)/);
    expect(lpCss).toMatch(/\.lp-due\{[^}]*text-transform:uppercase[^}]*background:var\(--as\);color:var\(--ai\)/);
  });
  it('phone is tall enough for all three rows at desktop and stacked (641-860px) widths', () => {
    expect(lpCss).toContain('.lp-phone{position:relative;width:340px;height:664px;');
    expect(lpCss).toContain('.lp-phone{width:300px;height:712px;margin:0 auto}');
  });
});
