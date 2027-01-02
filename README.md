# BashiBook

Offline-first **customer credit ledger** (book debt / udhar) for African shopkeepers.  
**Nigeria · English · ₦ Naira** · Vite + Preact + IndexedDB + PWA.

Live: https://bashibook.app

The old https://debtbook-neon.vercel.app address is disabled and now returns **402 `DEPLOYMENT_DISABLED`**. It does not redirect. See docs/domain-move.md.

**Public URL:** every user-facing link (Pay-me links, reminders footer, invite links, landing QR) is built from `PUBLIC_APP_URL` in `src/config.ts` (override with `VITE_PUBLIC_APP_URL` at build time). Switching to a custom domain is a one-line change there. `api/checkout.ts` keeps its own Stripe return-origin allow-list (`DEFAULT_ORIGIN`) — add the new domain there too when it is attached.

## Quick start

```bash
cd debtbook
npm install
npm run dev      # http://localhost:5173
npm run build
npm test
```

## Free vs Pro

| | Free | Pro |
|---|------|-----|
| Offline ledger (customers, credit sales, payments) | ✓ | ✓ |
| WhatsApp-first remind (+ SMS / share fallback) | ✓ | ✓ |
| Plain-text statement | ✓ | ✓ |
| Local JSON backup (export / import) | ✓ | ✓ |
| Optional PIN lock | ✓ | ✓ |
| Due-date overdue badges | ✓ | ✓ |
| CSV export (customers + balances + entries) | | ✓ |
| Encrypted cloud backup + multi-device sync | | ✓ |
| Pro badge / hide upgrade nag | | ✓ |

**Pricing:** $1.99/mo or $15/yr (USD, Stripe Checkout subscription).

**Try Pro tonight:** Settings → **BashiBook Pro** → **Activate Pro (demo)** — sets `plan=pro` for 30 days locally (no Stripe keys needed).

**Cloud backup / multi-device sync (Pro):** `api/cloud-backup.ts` stores encrypted blobs via [Vercel Blob](https://vercel.com/docs/storage/vercel-blob). Sync MVP reuses that snapshot channel: Unlock sync on a device (recovery code in IndexedDB only) → Sync now / auto-push. `GET ?id=&meta=1` returns timestamps without ciphertext. Requires `BLOB_READ_WRITE_TOKEN` (501 without it). Recovery code is never uploaded or logged.

**Real payments (Stripe):** `api/checkout.ts` creates a Stripe Checkout Session (subscription mode, inline `price_data`), `api/verify.ts` confirms it server-side (paid + active subscription) before Pro unlocks, and `api/webhook.ts` verifies `Stripe-Signature`. They return 501 until `STRIPE_SECRET_KEY` (checkout/verify) and `STRIPE_WEBHOOK_SECRET` (webhook) are set on Vercel. Webhook endpoint: `https://bashibook.app/api/webhook`. The old `https://debtbook-neon.vercel.app` host is disabled (402) and no longer answers `/api`. Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.updated`, `customer.subscription.deleted`. The earlier Paystack flow is in git history (commit f805ac5).

## Features (v2)

1. **Shop profile** — IndexedDB  
2. **Customers** — add / edit / search; optional phone, note, **due date**  
3. **Entries** — credit sale / payment; amount chips (₦500, 1k, 2k, 5k, 10k); market parse `3k` / `1.5k`  
4. **Balances** — home: **overdue first**, then highest debt; total outstanding  
5. **Quick actions** — Credit / Payment from the home list  
6. **Undo** — toast Undo (~10s) after save; or “Undo last” on customer detail (10 min)  
7. **Remind** — WhatsApp `wa.me` first (NG `0…` → `234…`), else SMS, else share/clipboard  
8. **Statement** — share / copy  
9. **PIN lock** — optional 4-digit; SHA-256(salt+pin); lock on tab return; hide totals when locked  
10. **Local backup** — Settings Export / Import JSON  
11. **Motion** — CSS-only press + enter animations; respects `prefers-reduced-motion`  
12. **PWA** — installable, offline shell  

## Balance math

```
customer balance = sum(credit sales) − sum(payments)
```

Amounts stored as **integer kobo** (1 ₦ = 100 kobo). Negative balances allowed (shop owes customer).

## Architecture

```
src/
  db/          IndexedDB schema (idb v2), repository, outbox
  lib/         money, sms, statement, pin, entitlement, backup, csv, router
  pages/       Setup, Home, Customer, Entry, Settings, Pro
  components/  Status badge, toast (+ Undo), money input (+ chips), PIN lock
  styles/      Mobile-first CSS + motion
api/           Vercel serverless stubs (checkout / webhook)
```

- **Routing:** hash (`#/customers/:id`, `#/settings/pro`)  
- **DB version 2:** optional `dueAt` on customers; `pinHash` / `pinSalt` / `entitlement` on shop  

## Payments note

Pro is billed in USD via **Stripe Checkout**. Never put secret keys in the PWA — only in Vercel env for `/api/*`. Until keys exist, **Activate Pro (demo)** is the supported path.

## License

MIT
