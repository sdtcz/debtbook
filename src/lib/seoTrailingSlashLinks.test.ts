import { describe, expect, it } from 'vitest';
import vercelJson from '../../vercel.json?raw';

// Links pasted into WhatsApp/X often gain a trailing slash (bashibook.app/gh/, /help/) or capitals
// (bashibook.app/NG). Those used to 404; they now redirect to the real page.
const CC = ['ng', 'gh', 'sl', 'lr', 'gm'];
const PAGES = ['credit-book-app', 'kippa-alternative', 'help', 'pricing', 'whatsapp-payment-reminder', 'credit-book-format'];
type Redirect = { source: string; destination: string; permanent: boolean; has?: unknown };
const v = JSON.parse(vercelJson) as { redirects: Redirect[]; rewrites: { source: string; destination: string }[] };
const find = (source: string) => v.redirects.find((x) => x.source === source);
const served = (path: string) => v.rewrites.some((x) => x.source === path);

describe('trailing-slash and capitalised links', () => {
  it('send /gh/ style short links to the country page (temporary, like /gh)', () => {
    const r = find('/:cc(ng|gh|sl|lr|gm|ke|ug)/');
    expect(r?.destination).toBe('/:cc/credit-book-app');
    expect(r?.permanent).toBe(false);
  });

  it('send /NG /GH /SL /LR /GM to the lower-case country page', () => {
    for (const c of CC) {
      const r = find(`/${c.toUpperCase()}`);
      expect(r?.destination).toBe(`/${c}/credit-book-app`);
      expect(served(`/${c}/credit-book-app`)).toBe(true);
    }
  });

  it('drop the trailing slash on country pages and SEO pages, only towards pages that are served', () => {
    expect(find('/:cc(ng|gh|sl|lr|gm|ke|ug)/credit-book-app/')).toMatchObject({ destination: '/:cc/credit-book-app', permanent: true });
    expect(find('/ng/kippa-alternative/')).toMatchObject({ destination: '/ng/kippa-alternative', permanent: true });
    expect(served('/ng/kippa-alternative')).toBe(true);
    const r = find(`/:page(${PAGES.join('|')})/`);
    expect(r).toMatchObject({ destination: '/:page', permanent: true });
    for (const p of PAGES) expect(served(`/${p}`)).toBe(true);
  });

  it('all come after the old-host redirect and apply on every host', () => {
    const host = v.redirects.findIndex((x) => Array.isArray(x.has));
    expect(host).toBe(0);
    const added = v.redirects.filter((x) => x.source.endsWith('/') || /^\/[A-Z]{2}$/.test(x.source));
    expect(added.length).toBe(15); // + /KE, /UG (Jan 2027) // + /ha/, /yo/, /HA, /YO and the two language-page trailing slashes (Jan 2027)
    for (const r of added) {
      expect(r.has).toBeUndefined();
      expect(v.redirects.indexOf(r)).toBeGreaterThan(host);
    }
  });
});
