import { describe, expect, it } from 'vitest';
import vercelJson from '../../vercel.json?raw';

// Short country links for posts (bashibook.app/gh, /ng, ...) land on that country's credit-book page
// instead of a 404. Query strings such as ?src=x-gh pass through the redirect.
const CC = ['ng', 'gh', 'sl', 'lr', 'gm'];
const v = JSON.parse(vercelJson) as {
  redirects: { source: string; destination: string; permanent: boolean; has?: unknown }[];
  rewrites: { source: string; destination: string }[];
};
const r = v.redirects.find((x) => x.destination === '/:cc/credit-book-app');

describe('short country links', () => {
  it('send /ng /gh /sl /lr /gm to the country page with a temporary redirect on every host', () => {
    expect(r?.source).toBe('/:cc(ng|gh|sl|lr|gm|ke|ug)');
    expect(r?.permanent).toBe(false);
    expect(r?.has).toBeUndefined();
  });

  it('only point at country pages that are actually served', () => {
    for (const c of CC) {
      expect(v.rewrites.some((x) => x.source === `/${c}/credit-book-app` && x.destination === `/${c}/credit-book-app.html`)).toBe(true);
    }
  });

  it('come after the old-host redirect, so debtbook-neon still forwards to bashibook.app first', () => {
    const host = v.redirects.findIndex((x) => Array.isArray(x.has));
    expect(host).toBe(0);
    expect(v.redirects.indexOf(r!)).toBeGreaterThan(host);
  });
});
