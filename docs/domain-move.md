# Domain move: debtbook-neon.vercel.app → bashibook.app (Oct 2026)

## Hosts
- `bashibook.app` is the production domain and canonical everywhere. The live app is served from Fly.io.
- `www.bashibook.app` 308-redirects to the apex, preserving query strings. HTTP redirects to HTTPS.
- `bashibook.fly.dev` serves the same app; canonical URLs point to bashibook.app.
- `debtbook-neon.vercel.app` (old address) is **disabled**. As of January 2027 it returns **402 `DEPLOYMENT_DISABLED`** for `/`, `/?app=1`, `/pricing`, `/sw.js`, `/api/geo`, and other paths. It does **not** redirect to bashibook.app.

Books are stored per origin in IndexedDB. A phone that never moved its book off the old address cannot use that page to transfer it while the host stays disabled.

## What the October 2026 move planned
The original host-based rule in `vercel.json` treated the old address like this:
- Many pages 308-redirected to the same path on bashibook.app, and query strings were kept.
- These were not redirected: `/` and `/index.html` (the app shell), `/assets/*`, `/app.js`, `/sw.js`, `/workbox-*`, the manifest and icons, and `/api/*`. That was meant to keep the Stripe webhook and API calls answering, and to let installed copies update.

That plan no longer matches production: the old Vercel deployment is off, so those paths return 402 instead of the migration screen or the API.

## Why the app shell was not hard-redirected
A phone's book lives in IndexedDB, which belongs to one origin (address). A hard redirect would make an existing book look gone. The in-app move flow (`src/main.tsx` → `src/lib/moveOld.tsx`) is still in the code for a phone that can still open the old origin:
- **No book on this phone, or already moved:** go to the same path, query and hash on bashibook.app. This also forwards Stripe's checkout return (`?session_id=…`).
- **A book on this phone:** the app opens as before with a "Move your book to bashibook.app" card.
  - Moving opens `bashibook.app/?app=1#/move-in` in a new tab, asks the PIN (if one is set), and hands the backup over with `window.postMessage`.
  - Messages only go between the two exact origins and the two windows; nothing goes through a server or a URL.
  - The new tab imports the book. It asks first if bashibook.app already holds a book, because an import replaces it.
  - The old copy is never deleted. After a successful move the old address redirects.
- **Fallback** (popup blocked, installed-app quirks): download the backup file, then use Settings → Restore backup on bashibook.app. Pro users can also restore from cloud with their recovery code.

Until the old host is restored, that in-app path cannot run for visitors who only have the old URL.

## Stripe
- Checkout `success_url` and `cancel_url` come from the request host in `api/checkout.ts` (`callbackOrigin`), not from env vars. The default origin is `https://bashibook.app`.
- Allowed hosts include `bashibook.app`, `www.bashibook.app`, and the old `*.vercel.app` names if a request still arrives with those hosts.
- Webhook endpoint should post to `https://bashibook.app/api/webhook`. The old `https://debtbook-neon.vercel.app/api/webhook` address is disabled with the rest of that host.
- Customer portal (`bpc_1SYwmBJySIXO9ypI73KqQYNK`, shared with InvoiceForge) has no default return URL; the app links to the portal login page.
