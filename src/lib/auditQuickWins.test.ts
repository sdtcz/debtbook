import { afterEach, describe, expect, it } from 'vitest';
import { initLocale, setLocale } from '../i18n';
import { inviteLink } from './growth';
import landing from '../pages/LandingPage.tsx?raw';
import main from '../main.tsx?raw';
import home from '../pages/HomePage.tsx?raw';
import settings from '../pages/SettingsPage.tsx?raw';
import install from '../components/InstallPrompt.tsx?raw';
import pricing from '../../public/pricing.html?raw';
import readme from '../../README.md?raw';
import domainMove from '../../docs/domain-move.md?raw';

type Fs = { readFileSync(p: string, enc: string): string };
const { readFileSync } = (await import(/* @vite-ignore */ 'node:' + 'fs')) as Fs;

const store = new Map<string, string>();
const ls = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => Array.from(store.keys())[i] ?? null,
  get length() {
    return store.size;
  },
} as Storage;

afterEach(() => {
  store.clear();
});

describe('Q8 ?lang= on first open', () => {
  it('uses ?lang=ha when no preference is saved', async () => {
    globalThis.localStorage = ls;
    Object.defineProperty(globalThis, 'location', { value: { search: '?app=1&lang=ha' }, configurable: true });
    expect(initLocale()).toBe('ha');
    expect(store.get('debtbook-locale')).toBe('ha');
  });

  it('keeps a saved preference even if ?lang= is present', async () => {
    globalThis.localStorage = ls;
    store.set('debtbook-locale', 'yo');
    Object.defineProperty(globalThis, 'location', { value: { search: '?lang=ha' }, configurable: true });
    expect(initLocale()).toBe('yo');
  });

  it('invite links carry the current language', async () => {
    globalThis.localStorage = ls;
    await setLocale('yo');
    expect(inviteLink('inv', 'bb-abc123')).toContain('lang=yo');
  });
});

describe('Q3 install prompt stays off the startup path', () => {
  it('captures beforeinstallprompt in main and lazy-loads the card', () => {
    expect(main).toContain("addEventListener('beforeinstallprompt'");
    expect(main).toContain('preventDefault');
    expect(home).toContain("import('../components/InstallPrompt')");
    expect(settings).toContain("import('../components/InstallPrompt')");
    expect(install).toContain('Install BashiBook');
    expect(install).toContain('Shigar da BashiBook');
    expect(install).toContain('Fi BashiBook sórí ẹrọ');
    expect(install).toContain('Add to Home Screen');
  });
});

describe('Q5 Q6 Q7 copy and markup', () => {
  it('pricing contrast, Yes/No text, and colgroup headers', () => {
    expect(pricing).toContain('text-transform:uppercase;color:#fff');
    expect(pricing).toContain('<span class="vh">Yes</span>');
    expect(pricing).toContain('<span class="vh">No</span>');
    expect(pricing).toContain('aria-hidden="true">✓');
    expect(pricing).toContain('<th colspan="3" scope="colgroup">');
    expect(pricing).not.toContain('aria-label="Yes"');
    expect(pricing).not.toContain('<th></th>');
  });

  it('desktop demo can show naira for Nigerian visitors', () => {
    expect(landing).toContain('₦12,500');
    expect(landing).toContain('₦9,000');
    expect(landing).toContain('₦52,500');
    expect(landing).toContain('₦74,000');
    expect(landing).toContain('₦61,500');
    expect(landing).toContain("settled: '₦0'");
    expect(landing).toContain('<main>');
  });

  it('docs no longer claim the old Vercel address works', () => {
    expect(readme).toContain('402');
    expect(readme).not.toMatch(/address redirects/);
    expect(domainMove).toContain('DEPLOYMENT_DISABLED');
    expect(domainMove).toContain('does **not** redirect');
  });
});

describe('tap targets listed in the audit', () => {
  it('raises the remaining short controls to 44px', () => {
    const css = readFileSync('src/styles/app.css', 'utf8');
    const lp = readFileSync('src/styles/landing.css', 'utf8');
    expect(css).toMatch(/\.pro-cur-opt \{\s*min-height: 44px/);
    expect(css).toMatch(/\.pro-manage-billing a \{[^}]*min-height: 44px/);
    expect(lp).toContain('.lp-sm{min-height:44px');
    expect(lp).toMatch(/\.lp summary\{[^}]*min-height:44px/);
    expect(lp).toContain('.lp-foot a{display:inline-flex;align-items:center;min-height:44px}');
  });
});
