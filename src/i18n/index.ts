import { en, type MessageKey } from './locales/en';
import { registerDueDateNames } from '../lib/dueDateRegistry';

export type Locale = 'en' | 'ha' | 'yo';
export type { MessageKey };

const STORAGE_KEY = 'debtbook-locale'; // KEEP: avoid resetting user locale preference

type Catalog = Record<MessageKey, string>;

// English ships in the main bundle; Hausa/Yoruba are separate chunks fetched
// only when chosen (the service worker precaches them, so they work offline).
const catalogs: Partial<Record<Locale, Catalog>> = { en: en as Catalog };
const loaders: Record<Exclude<Locale, 'en'>, () => Promise<Catalog>> = {
  ha: () =>
    import('./locales/ha').then((m) => {
      registerDueDateNames('ha', m.dueDateNames);
      return m.ha;
    }),
  yo: () =>
    import('./locales/yo').then((m) => {
      registerDueDateNames('yo', m.dueDateNames);
      return m.yo;
    }),
};
const loading = new Map<Locale, Promise<void>>();

/** Make sure a locale's strings are loaded (resolves immediately for en / cached). */
export function loadLocale(locale: Locale): Promise<void> {
  if (catalogs[locale]) return Promise.resolve();
  let p = loading.get(locale);
  if (!p) {
    p = loaders[locale as Exclude<Locale, 'en'>]()
      .then((c) => {
        catalogs[locale] = c;
      })
      .finally(() => loading.delete(locale));
    loading.set(locale, p);
  }
  return p;
}

function notify(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* ignore subscriber errors */
    }
  }
}

/** Switch once strings are ready; stays on the current language if the chunk fails to load. */
let wanted: Locale = 'en';
function switchTo(locale: Locale): Promise<void> {
  wanted = locale;
  const apply = () => {
    if (wanted !== locale) return; // a newer choice won the race
    const changed = locale !== current;
    current = locale;
    applyDocumentLang(current);
    if (changed) notify();
  };
  if (catalogs[locale]) {
    apply();
    return Promise.resolve();
  }
  return loadLocale(locale).then(apply, () => undefined);
}

export const LOCALE_OPTIONS: { id: Locale; nativeName: string }[] = [
  { id: 'en', nativeName: 'English' },
  { id: 'ha', nativeName: 'Hausa' },
  { id: 'yo', nativeName: 'Yorùbá' },
];

let current: Locale = 'en';
const listeners = new Set<() => void>();

function isLocale(v: unknown): v is Locale {
  return v === 'en' || v === 'ha' || v === 'yo';
}

function readStored(): Locale | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return isLocale(v) ? v : null;
  } catch {
    return null;
  }
}

function writeStored(locale: Locale): void {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    /* ignore quota / private mode */
  }
}


/* Region: "{{shops}}" reads "Nigerian shops" only in Nigeria, "small shops" elsewhere (see lib/region). */
let regionNigeria = false;

export function setRegionNigeria(on: boolean): void {
  if (on === regionNigeria) return;
  regionNigeria = on;
  applyDocumentLang(current);
  notify();
}

/** The geo answer changed (Ghana arrives after first paint): wake screens that pick a default from it. */
let regionCountry: string | null = null;
export function setRegionCountry(c: string | null): void {
  if (c === regionCountry) return;
  regionCountry = c;
  notify();
}

export function isRegionNigeria(): boolean {
  return regionNigeria;
}

/* Values filled into every string unless passed explicitly, e.g. {{sym}} / {{code}} / {{zero}} for the shop currency. */
let autoVars: Record<string, string> = {};

export function setAutoVars(v: Record<string, string>): void {
  const next = { ...autoVars, ...v };
  if (Object.keys(next).every((k) => next[k] === autoVars[k])) return;
  autoVars = next;
  notify();
}

function applyDocumentLang(locale: Locale): void {
  try {
    // en-NG etc. only in Nigeria (native date inputs lean toward dd/mm there); plain tags elsewhere.
    document.documentElement.lang = regionNigeria ? `${locale}-NG` : locale;
  } catch {
    /* ignore SSR / non-DOM */
  }
}

/** Call once at startup (and after shop load) to hydrate from storage / shop. */
export function initLocale(shopLocale?: string | null): Locale {
  const fromShop = isLocale(shopLocale) ? shopLocale : null;
  const fromStorage = readStored();
  const q = location.search.split('lang=')[1]?.slice(0, 2);
  const next = fromStorage || (isLocale(q) ? q : null) || fromShop || 'en';
  if (!fromStorage) writeStored(next);
  void switchTo(next);
  return next;
}

/** Resolves when the stored language's strings are ready (await before first render). */
export function localeReady(): Promise<void> {
  const want = readStored() || current;
  return switchTo(want);
}

export function getLocale(): Locale {
  return current;
}

export function localeNativeName(locale: Locale = current): string {
  return (
    catalogs[locale]?.[`locale.name.${locale}` as MessageKey] ||
    LOCALE_OPTIONS.find((o) => o.id === locale)?.nativeName ||
    locale
  );
}

type Vars = Record<string, string | number>;

export function t(key: MessageKey, vars?: Vars, locale?: Locale): string {
  const loc = locale || current;
  let s = catalogs[loc]?.[key] ?? en[key] ?? String(key);
  if (s.includes('{{shops}}') && !(vars && 'shops' in vars)) {
    s = s.replace(/\{\{shops\}\}/g, t(regionNigeria ? 'region.shopsNG' : 'region.shops', undefined, loc));
  }
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      s = s.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v));
    }
  }
  if (s.includes('{{')) s = s.replace(/\{\{(\w+)\}\}/g, (m, k: string) => autoVars[k] ?? m);
  return s;
}

export function setLocale(locale: Locale): Promise<void> {
  if (!isLocale(locale)) return Promise.resolve();
  writeStored(locale);
  return switchTo(locale);
}

export function subscribeLocale(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// Hydrate from localStorage ASAP (shop sync happens later via initLocale)
initLocale();
