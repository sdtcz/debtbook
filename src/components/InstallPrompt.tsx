import { useEffect, useState } from 'preact/hooks';
import { getLocale, type Locale } from '../i18n';

type Copy = {
  title: string;
  body: string;
  install: string;
  later: string;
  ios: string;
  other: string;
  row: string;
  rowSub: string;
  done: string;
};

const STR: Record<Locale, Copy> = {
  en: {
    title: 'Install BashiBook',
    body: 'Add it to your home screen so the book opens in one tap.',
    install: 'Install',
    later: 'Not now',
    ios: 'On iPhone: tap Share, then Add to Home Screen.',
    other: 'Open the browser menu and choose Install app or Add to Home screen.',
    row: 'Install BashiBook',
    rowSub: 'Keep the book on your home screen',
    done: 'Already on this home screen',
  },
  ha: {
    title: 'Shigar da BashiBook',
    body: 'Saka shi a allon farko don buɗe littafin da taɓawa ɗaya.',
    install: 'Shigar',
    later: 'Ba yanzu ba',
    ios: 'A iPhone: taɓa Share, sannan Add to Home Screen.',
    other: 'Buɗe menu na browser ka zaɓi Install app ko Add to Home screen.',
    row: 'Shigar da BashiBook',
    rowSub: 'Ajiye littafin a allon farko',
    done: 'Yana kan wannan allon farko',
  },
  yo: {
    title: 'Fi BashiBook sórí ẹrọ',
    body: 'Fi í sí ojú-iṣẹ́ ibẹ̀rẹ̀ kí ìwé náà lè ṣí ní ìfọwọ́kàn kan.',
    install: 'Fi sórí ẹrọ',
    later: 'Kì í ṣe báyìí',
    ios: 'Lórí iPhone: tẹ Share, lẹ́yìn náà Add to Home Screen.',
    other: 'Ṣí àkójọ aṣàwákiri kí o yan Install app tàbí Add to Home screen.',
    row: 'Fi BashiBook sórí ẹrọ',
    rowSub: 'Pa ìwé náà mọ́ sí ojú-iṣẹ́ ibẹ̀rẹ̀',
    done: 'Ó ti wà lórí ojú-iṣẹ́ yìí',
  },
};

const DISMISS_KEY = 'bb-install-dismiss';
const INSTALLED_KEY = 'bb-inst';

type Bip = Event & { prompt: () => Promise<void> };

function copy(): Copy {
  return STR[getLocale()] || STR.en;
}

function standalone(): boolean {
  try {
    return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

function installed(): boolean {
  try {
    return standalone() || localStorage.getItem(INSTALLED_KEY) === '1';
  } catch {
    return standalone();
  }
}

function dismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

function iosSafari(): boolean {
  const ua = navigator.userAgent || '';
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return iOS && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

function bip(): Bip | undefined {
  return (window as unknown as { b?: Bip }).b;
}

async function promptInstall(): Promise<boolean> {
  const ev = bip();
  if (!ev) return false;
  await ev.prompt();
  (window as unknown as { b?: Bip }).b = undefined;
  return true;
}

function useInstallTick(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const bump = () => setN((x) => x + 1);
    const onInstalled = () => {
      try {
        localStorage.setItem(INSTALLED_KEY, '1');
      } catch {
        /* ignore */
      }
      bump();
    };
    addEventListener('beforeinstallprompt', bump);
    addEventListener('appinstalled', onInstalled);
    return () => {
      removeEventListener('beforeinstallprompt', bump);
      removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  return n;
}

export function InstallPromptCard() {
  useInstallTick();
  const [gone, setGone] = useState(() => installed() || dismissed());
  if (gone || installed()) return null;
  const t = copy();
  const canPrompt = Boolean(bip());
  const hint = canPrompt ? t.body : iosSafari() ? t.ios : t.other;
  return (
    <div class="growth-card install" role="status">
      <div class="growth-card-body">
        <strong>{t.title}</strong>
        <span>{hint}</span>
      </div>
      <div class="growth-card-actions">
        {canPrompt && (
          <button type="button" class="btn btn-primary" onClick={() => void promptInstall()}>
            {t.install}
          </button>
        )}
        <button
          type="button"
          class="pro-hint-dismiss"
          aria-label={t.later}
          onClick={() => {
            try {
              localStorage.setItem(DISMISS_KEY, '1');
            } catch {
              /* ignore */
            }
            setGone(true);
          }}
        >
          ×
        </button>
      </div>
    </div>
  );
}

export function InstallSettingsRow() {
  useInstallTick();
  const [open, setOpen] = useState(false);
  if (standalone()) return null;
  const t = copy();
  const done = installed();
  const canPrompt = Boolean(bip());
  return (
    <>
      <button
        type="button"
        class="settings-row"
        onClick={() => {
          if (done) return;
          if (canPrompt) void promptInstall();
          else setOpen((v) => !v);
        }}
      >
        <span class="settings-row-icon" aria-hidden="true">
          ⬇
        </span>
        <span class="settings-row-body">
          <span class="settings-row-title">{t.row}</span>
          <span class="settings-row-sub">{done ? t.done : t.rowSub}</span>
        </span>
        <span class="settings-row-trail">
          <span class="chev" aria-hidden="true">
            ›
          </span>
        </span>
      </button>
      {open && !done && !canPrompt && (
        <div class="settings-row-panel">
          <p class="hint">{iosSafari() ? t.ios : t.other}</p>
        </div>
      )}
    </>
  );
}
