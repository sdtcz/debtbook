import { currencySymbol, getCurrency, setCurrency } from '../lib/money';
import { CurrencyOptions } from '../components/CurrencyOptions';
import { BackButton } from '../components/BackButton';
import { useEffect, useRef, useState } from 'preact/hooks';
import { LogoutSheet } from '../components/LogoutSheet';
import { notifyChanged, StatusBadge } from '../components/StatusBadge';
import { APP_BUILD, APP_VERSION, STRIPE_BILLING_PORTAL_URL, SUPPORT_EMAIL } from '../config';
import {
  clearPin,
  getDashboardBalances,
  getShop,
  listCustomers,
  listEntriesForCustomer,
  listRemovedCustomers,
  restoreCustomer,
  saveShop,
  setChaseReminderPrefs,
  setCloudBackupMeta,
  setPin,
  setPinBeforeDelete,
  setShopLocale,
  updateShopFields,
} from '../db/repo';
import { useLocale } from '../hooks/useLocale';
import { useOnline } from '../hooks/useOnline';
import {
  LOCALE_OPTIONS,
  localeNativeName,
  t as tNow,
  type Locale,
  type MessageKey,
} from '../i18n';
import { downloadJson, exportBackup, importBackup, readJsonFile } from '../lib/backup';
import {
  decryptBackup,
  deriveBackupId,
  encryptBackup,
  formatRecoveryCode,
  generateRecoveryCode,
  isValidRecoveryCode,
} from '../lib/cloudBackup';
import {
  CloudBackupApiError,
  fetchCloudBackup,
  uploadCloudBackup,
} from '../lib/cloudBackupApi';
import {
  getSyncStatus,
  lockDeviceSync,
  runSyncNow,
  unlockDeviceForSync,
} from '../lib/deviceSync';
import { unlockSyncOnDevice } from '../lib/syncUnlock';
import {
  deleteMyCloudBackup,
  NeedRecoveryCodeError,
  unlockedCodeForThisBackup,
} from '../lib/cloudBackupDelete';
import { buildCsvExport, downloadCsv } from '../lib/csv';
import { getEntitlement, isPro } from '../lib/entitlement';
import { trialStatus, type TrialStatus } from '../lib/trial';
import {
  FEEDBACK_TOPICS,
  buildFeedbackMessage,
  copyFeedback,
  openFeedbackWhatsApp,
  rememberFeedbackSent,
  type FeedbackTopicId,
} from '../lib/feedback';
import { hashPin, isValidPin, randomSalt } from '../lib/pin';
import { guardDelete, guardExport } from '../lib/pinGuard';
import { navigate } from '../lib/router';
import { signOutAndErase, signOutKeepData } from '../lib/session';
import {
  attributionLabel,
  brandFooterEnabled,
  openInviteWhatsApp,
  rememberBackupExported,
  setBrandFooterEnabled,
} from '../lib/growth';
import type { ToastAction } from '../hooks/useToast';
import type { Customer } from '../lib/types';
import {
  notificationPermission,
  normalizeChaseTime,
  requestChaseNotificationPermission,
  resolveChasePrefs,
  writeChasePrefsToStorage,
} from '../lib/chaseReminders';
import { deviceLocale } from '../lib/dates';
import type { InstallSettingsRow as InstallSettingsRowType } from '../components/InstallPrompt';

interface Props {
  toast: (msg: string, opts?: { ms?: number; action?: ToastAction }) => void;
  onPinChanged?: () => void;
  /** Called after Log out completes (keep = data kept on this phone). */
  onLoggedOut?: (mode: 'keep' | 'erase') => void;
}

export function SettingsPage({ toast, onPinChanged, onLoggedOut }: Props) {
  const { locale, setLocale, t } = useLocale();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [hasPin, setHasPin] = useState(false);
  const [pinBeforeDelete, setPinBeforeDeleteState] = useState(false);
  const [showPinForm, setShowPinForm] = useState(false);
  const [syncUnlocked, setSyncUnlocked] = useState(false);
  const [syncPendingLocal, setSyncPendingLocal] = useState(false);
  const [showSyncUnlock, setShowSyncUnlock] = useState(false);
  const [syncUnlockCode, setSyncUnlockCode] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackTopics, setFeedbackTopics] = useState<FeedbackTopicId[]>([]);
  const [feedbackNote, setFeedbackNote] = useState('');
  const [pro, setPro] = useState(false);
  const [trial, setTrial] = useState<TrialStatus>({ state: 'available', daysLeft: 0 });
  const [entLabel, setEntLabel] = useState('Free');
  const [InstallRow, setInstallRow] = useState<typeof InstallSettingsRowType | null>(null);
  const [expLabel, setExpLabel] = useState('');
  const [cloudEnabled, setCloudEnabled] = useState(false);
  const [lastCloudAt, setLastCloudAt] = useState<number | undefined>();
  const [showCloudEnable, setShowCloudEnable] = useState(false);
  const [pendingRecoveryCode, setPendingRecoveryCode] = useState('');
  const [showCloudRestore, setShowCloudRestore] = useState(false);
  const [restoreCode, setRestoreCode] = useState('');
  const [cloudBusy, setCloudBusy] = useState(false);
  const [showCloudDelete, setShowCloudDelete] = useState(false);
  const [deleteCode, setDeleteCode] = useState('');
  const [deleteHasCode, setDeleteHasCode] = useState(false);
  const [chaseEnabled, setChaseEnabled] = useState(false);
  const [chaseTime, setChaseTime] = useState('09:00');
  const [payConfigured, setPayConfigured] = useState(false);
  const [paySubtitle, setPaySubtitle] = useState('');
  const [notifPerm, setNotifPerm] = useState<
    NotificationPermission | 'unsupported'
  >(() => notificationPermission());
  const [showLogout, setShowLogout] = useState(false);
  const [footerOn, setFooterOn] = useState(() => brandFooterEnabled());
  const [removed, setRemoved] = useState<Customer[]>([]);
  const [showRemoved, setShowRemoved] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const online = useOnline();

  const refresh = async () => {
    const s = await getShop();
    if (s) {
      setName(s.name);
      setHasPin(Boolean(s.pinHash && s.pinSalt));
      setPinBeforeDeleteState(Boolean(s.pinBeforeDelete && s.pinHash && s.pinSalt));
      setPro(isPro(s));
      setTrial(trialStatus(s));
      const e = getEntitlement(s);
      setEntLabel(e.plan === 'pro' ? t('common.pro') : t('common.free'));
      setExpLabel(
        e.plan === 'pro' && e.exp
          ? t('settings.until', {
              date: new Date(e.exp).toLocaleDateString(deviceLocale()),
            })
          : e.plan === 'pro' && e.source
            ? String(e.source)
            : t('settings.ledgerBackupPin'),
      );
      setCloudEnabled(Boolean(s.cloudBackupEnabled && s.cloudBackupId));
      setLastCloudAt(s.lastCloudBackupAt);
      const chase = resolveChasePrefs(s);
      setChaseEnabled(chase.enabled);
      setChaseTime(chase.time);
      const bank = (s.payBankName || '').trim();
      const acct = (s.payAccountNumber || '').trim();
      const configured = Boolean(
        bank || acct || (s.payAccountName || '').trim() || (s.payLinkUrl || '').trim(),
      );
      setPayConfigured(configured);
      if (acct.length >= 4) {
        setPaySubtitle(`••••${acct.slice(-4)}`);
      } else if (bank) {
        setPaySubtitle(bank);
      } else if (configured) {
        setPaySubtitle(t('settings.payMeSubConfigured'));
      } else {
        setPaySubtitle(t('settings.payMeSubSetup'));
      }
    } else {
      const chase = resolveChasePrefs(null);
      setChaseEnabled(chase.enabled);
      setChaseTime(chase.time);
      setPayConfigured(false);
      setPaySubtitle(t('settings.payMeSubSetup'));
    }
    setNotifPerm(notificationPermission());
    try {
      setRemoved(await listRemovedCustomers());
    } catch {
      setRemoved([]);
    }
    try {
      const st = await getSyncStatus();
      setSyncUnlocked(st.unlocked);
      setSyncPendingLocal(st.pendingLocal);
      if (st.lastCloudBackupAt) setLastCloudAt(st.lastCloudBackupAt);
    } catch {
      setSyncUnlocked(false);
      setSyncPendingLocal(false);
    }
  };

  useEffect(() => {
    refresh();
  }, [locale]);

  useEffect(() => {
    import('../components/InstallPrompt')
      .then((m) => setInstallRow(() => m.InstallSettingsRow))
      .catch(() => {});
  }, []);

  const changeLanguage = async (next: Locale) => {
    if (next === locale) return;
    await setLocale(next);
    try {
      await setShopLocale(next);
    } catch {
      /* shop may not exist yet — localStorage is enough */
    }
    // Toast in the NEW language
    toast(tNow('settings.languageChanged', { lang: localeNativeName(next) }, next));
  };

  const save = async (e: Event) => {
    e.preventDefault();
    if (!name.trim()) {
      toast(t('settings.shopNameRequired'));
      return;
    }
    setBusy(true);
    try {
      await saveShop(name);
      notifyChanged();
      toast(t('settings.shopUpdated'));
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const changeCurrency = async (code: string) => {
    try {
      await updateShopFields({ currency: code });
      setCurrency(code);
      notifyChanged();
      toast(t('settings.currencyChanged', { code }));
    } catch {
      toast(t('setup.couldNotSave'));
    }
  };

  const togglePinBeforeDelete = async () => {
    if (!hasPin) {
      toast(t('settings.pinBeforeDeleteNeedPin'));
      return;
    }
    const next = !pinBeforeDelete;
    if (!next && !(await guardDelete(getShop))) return;
    await setPinBeforeDelete(next);
    setPinBeforeDeleteState(next);
    notifyChanged();
    toast(next ? t('settings.pinBeforeDeleteOnToast') : t('settings.pinBeforeDeleteOffToast'));
  };

  const savePin = async () => {
    if (!isValidPin(pinInput)) {
      toast(t('settings.pinMustBe4'));
      return;
    }
    const salt = randomSalt();
    const hash = await hashPin(salt, pinInput);
    await setPin(hash, salt);
    setPinInput('');
    setShowPinForm(false);
    notifyChanged();
    onPinChanged?.();
    await refresh();
    toast(t('settings.pinEnabled'));
  };

  const removePin = async () => {
    if (!confirm(t('settings.removePinConfirm'))) return;
    // When "Ask PIN before deleting" is on, removing the PIN needs the PIN too
    // (otherwise anyone holding the unlocked phone could switch the guard off).
    if (!(await guardDelete(getShop))) return;
    await clearPin();
    setShowPinForm(false);
    onPinChanged?.();
    await refresh();
    toast(t('settings.pinRemoved'));
  };

  const doExport = async () => {
    if (!(await guardExport(getShop))) return;
    const data = await exportBackup();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJson(`bashibook-backup-${stamp}.json`, data);
    rememberBackupExported();
    toast(t('settings.backupDownloaded'));
  };

  const doImport = async (file: File) => {
    if (!confirm(t('settings.importConfirm'))) {
      return;
    }
    try {
      const data = await readJsonFile(file);
      const result = await importBackup(data);
      notifyChanged();
      await refresh();
      toast(
        t('settings.imported', {
          customers: result.customers,
          entries: result.entries,
        }),
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : t('settings.importFailed'));
    }
  };

  const doCsv = async () => {
    if (!pro) {
      toast(t('settings.csvPro'), {
        ms: 5000,
        action: {
          label: t('common.upgrade'),
          onClick: () => navigate('/settings/pro'),
        },
      });
      return;
    }
    if (!(await guardExport(getShop))) return;
    const dash = await getDashboardBalances();
    const map = new Map<string, Awaited<ReturnType<typeof listEntriesForCustomer>>>();
    for (const row of dash.customers) {
      map.set(row.customer.id, await listEntriesForCustomer(row.customer.id));
    }
    const csv = buildCsvExport(dash.customers, map);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(`bashibook-export-${stamp}.csv`, csv);
    toast(t('settings.csvDownloaded'));
  };

  const proGateCloud = (): boolean => {
    if (!pro) {
      toast(t('settings.cloudPro'), {
        ms: 5000,
        action: {
          label: t('common.upgrade'),
          onClick: () => navigate('/settings/pro'),
        },
      });
      return false;
    }
    return true;
  };

  const startCloudEnable = () => {
    if (!proGateCloud()) return;
    if (!online) {
      toast(t('settings.offlineEnableCloud'));
      return;
    }
    setPendingRecoveryCode(generateRecoveryCode());
    setShowCloudEnable(true);
    setShowCloudRestore(false);
  };

  const cancelCloudEnable = () => {
    setShowCloudEnable(false);
    setPendingRecoveryCode('');
  };

  const confirmCloudEnable = async () => {
    if (!pendingRecoveryCode) return;
    if (!confirm(t('settings.cloudConfirmSaved'))) {
      return;
    }
    setCloudBusy(true);
    try {
      const payload = await exportBackup();
      const enc = await encryptBackup(payload, pendingRecoveryCode);
      await uploadCloudBackup(enc);
      await setCloudBackupMeta({
        cloudBackupEnabled: true,
        cloudBackupId: enc.backupId,
        lastCloudBackupAt: Date.now(),
      });
      await unlockSyncOnDevice(pendingRecoveryCode, enc.backupId);
      setShowCloudEnable(false);
      setPendingRecoveryCode('');
      notifyChanged();
      await refresh();
      toast(t('settings.cloudEnabled'));
    } catch (err) {
      const msg =
        err instanceof CloudBackupApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : t('settings.cloudFailed');
      toast(msg);
    } finally {
      setCloudBusy(false);
    }
  };

  const doCloudBackupNow = async () => {
    if (!proGateCloud()) return;
    if (!online) {
      toast(t('settings.offlineUploadCloud'));
      return;
    }
    const s = await getShop();
    if (!s?.cloudBackupId) {
      startCloudEnable();
      return;
    }
    setCloudBusy(true);
    try {
      const result = await runSyncNow({});
      if (result.action === 'locked') {
        setShowSyncUnlock(true);
        toast(t('settings.syncUnlockPrompt'));
        return;
      }
      if (result.action === 'offline') {
        toast(t('settings.syncOffline'));
        return;
      }
      if (result.action === 'need_confirm_restore') {
        if (!confirm(t('settings.syncPullConfirm'))) return;
        const restored = await runSyncNow({ confirmRestore: true });
        if (restored.action === 'restored') {
          notifyChanged();
          await refresh();
          toast(
            t('settings.syncRestored', {
              customers: restored.result.customers,
              entries: restored.result.entries,
            }),
          );
        }
        return;
      }
      if (result.action === 'pushed') {
        notifyChanged();
        await refresh();
        toast(t('settings.cloudUploaded'));
        return;
      }
      if (result.action === 'up_to_date') {
        toast(t('settings.syncUpToDate'));
        return;
      }
      if (result.action === 'restored') {
        notifyChanged();
        await refresh();
        toast(
          t('settings.syncRestored', {
            customers: result.result.customers,
            entries: result.result.entries,
          }),
        );
      }
    } catch (err) {
      const msg =
        err instanceof CloudBackupApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : t('settings.cloudFailed');
      toast(msg);
    } finally {
      setCloudBusy(false);
    }
  };

  const onCloudBackupRow = () => {
    if (!proGateCloud()) return;
    if (cloudEnabled) {
      doCloudBackupNow();
    } else {
      startCloudEnable();
    }
  };

  const doCloudRestore = async () => {
    if (!online) {
      toast(t('settings.offlineRestoreCloud'));
      return;
    }
    if (!isValidRecoveryCode(restoreCode)) {
      toast(t('settings.invalidRecoveryFormat'));
      return;
    }
    if (!confirm(t('settings.restoreCloudConfirm'))) {
      return;
    }
    setCloudBusy(true);
    try {
      const backupId = await deriveBackupId(restoreCode);
      const blob = await fetchCloudBackup(backupId);
      const data = await decryptBackup(blob, restoreCode);
      const result = await importBackup(data);
      await setCloudBackupMeta({
        cloudBackupEnabled: true,
        cloudBackupId: backupId,
        lastCloudBackupAt: blob.meta?.exportedAt || Date.now(),
      });
      await unlockSyncOnDevice(restoreCode, backupId);
      setShowCloudRestore(false);
      setRestoreCode('');
      notifyChanged();
      await refresh();
      toast(
        t('settings.restored', {
          customers: result.customers,
          entries: result.entries,
        }),
      );
    } catch (err) {
      const msg =
        err instanceof CloudBackupApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : t('settings.cloudRestoreFailed');
      toast(msg);
    } finally {
      setCloudBusy(false);
    }
  };

  const openCloudDelete = async () => {
    if (showCloudDelete) {
      setShowCloudDelete(false);
      setDeleteCode('');
      return;
    }
    if (!online) {
      toast(t('settings.offlineDeleteCloud'));
      return;
    }
    setDeleteHasCode(Boolean(await unlockedCodeForThisBackup()));
    setShowCloudDelete(true);
    setShowCloudEnable(false);
    setShowCloudRestore(false);
  };

  const doCloudDelete = async () => {
    if (!online) {
      toast(t('settings.offlineDeleteCloud'));
      return;
    }
    if (!deleteHasCode && !isValidRecoveryCode(deleteCode)) {
      toast(t('settings.invalidRecoveryFormat'));
      return;
    }
    if (!confirm(t('settings.cloudDeleteConfirm'))) return;
    setCloudBusy(true);
    try {
      await deleteMyCloudBackup(deleteHasCode ? undefined : deleteCode);
      setShowCloudDelete(false);
      setDeleteCode('');
      notifyChanged();
      await refresh();
      toast(t('settings.cloudDeleted'));
    } catch (err) {
      if (err instanceof NeedRecoveryCodeError) {
        setDeleteHasCode(false);
        toast(t('settings.cloudDeleteNeedCode'));
        return;
      }
      toast(
        err instanceof CloudBackupApiError && err.status === 0
          ? t('settings.offlineDeleteCloud')
          : t('settings.cloudDeleteFailed'),
      );
    } finally {
      setCloudBusy(false);
    }
  };

  const copyRecoveryCode = async () => {
    try {
      await navigator.clipboard.writeText(pendingRecoveryCode);
      toast(t('settings.recoveryCopied'));
    } catch {
      toast(t('settings.copyFailedWrite'));
    }
  };

  const toggleFeedbackTopic = (id: FeedbackTopicId) => {
    setFeedbackTopics((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const composeFeedback = async () => {
    let customerCount: number | undefined;
    try {
      const customers = await listCustomers();
      customerCount = customers.length;
    } catch {
      /* skip count if DB unavailable */
    }
    return buildFeedbackMessage({
      topicIds: feedbackTopics,
      note: feedbackNote,
      shopName: name.trim() || undefined,
      plan: entLabel,
      customerCount,
      appVersion: `BashiBook ${APP_VERSION}${APP_BUILD ? ` (${APP_BUILD})` : ''}${
        attributionLabel() ? ` · via ${attributionLabel()}` : ''
      }`,
    });
  };

  const sendFeedbackWhatsApp = async () => {
    const text = await composeFeedback();
    openFeedbackWhatsApp(text);
    rememberFeedbackSent();
    toast(t('settings.thanksWhatsApp'));
  };

  const copyFeedbackMessage = async () => {
    const text = await composeFeedback();
    const ok = await copyFeedback(text);
    if (ok) {
      rememberFeedbackSent();
      toast(t('settings.thanksCopied'));
    } else {
      toast(t('settings.copyFailedWhatsApp'));
    }
  };

  const feedbackLabel = (id: FeedbackTopicId): string => {
    return t(`feedback.topic.${id}` as MessageKey);
  };



  const persistChase = async (next: { enabled?: boolean; time?: string }) => {
    const enabled = next.enabled !== undefined ? next.enabled : chaseEnabled;
    const time = normalizeChaseTime(next.time !== undefined ? next.time : chaseTime);
    writeChasePrefsToStorage({ enabled, time });
    setChaseEnabled(enabled);
    setChaseTime(time);
    try {
      await setChaseReminderPrefs({
        chaseReminderEnabled: enabled,
        chaseReminderTime: time,
      });
      notifyChanged();
    } catch {
      /* shop may not exist — localStorage is enough */
    }
  };

  const toggleChaseDaily = async () => {
    const next = !chaseEnabled;
    await persistChase({ enabled: next });
    toast(next ? t('settings.chaseDaily') + ' — ' + t('common.on') : t('settings.chaseDaily') + ' — ' + t('common.off'));
    if (next && notificationPermission() === 'default') {
      const perm = await requestChaseNotificationPermission();
      setNotifPerm(perm === 'unsupported' ? 'unsupported' : perm);
    }
  };

  const onChaseTime = async (value: string) => {
    const time = normalizeChaseTime(value);
    setChaseTime(time);
    await persistChase({ time });
  };


  const doSyncNow = async () => {
    if (!proGateCloud()) return;
    if (!cloudEnabled) {
      toast(t('settings.syncNeedCloud'));
      return;
    }
    if (!online) {
      toast(t('settings.syncOffline'));
      return;
    }
    setSyncBusy(true);
    try {
      let result = await runSyncNow({});
      if (result.action === 'locked') {
        setShowSyncUnlock(true);
        toast(t('settings.syncUnlockPrompt'));
        return;
      }
      if (result.action === 'offline') {
        toast(t('settings.syncOffline'));
        return;
      }
      if (result.action === 'need_confirm_restore') {
        if (!confirm(t('settings.syncPullConfirm'))) return;
        result = await runSyncNow({ confirmRestore: true });
      }
      if (result.action === 'restored') {
        notifyChanged();
        await refresh();
        toast(
          t('settings.syncRestored', {
            customers: result.result.customers,
            entries: result.result.entries,
          }),
        );
        return;
      }
      if (result.action === 'pushed') {
        notifyChanged();
        await refresh();
        toast(t('settings.syncPushed'));
        return;
      }
      if (result.action === 'up_to_date') {
        toast(t('settings.syncUpToDate'));
      }
    } catch (err) {
      const msg =
        err instanceof CloudBackupApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : t('settings.cloudFailed');
      toast(msg);
    } finally {
      setSyncBusy(false);
    }
  };

  const confirmUnlockSync = async () => {
    if (!isValidRecoveryCode(syncUnlockCode)) {
      toast(t('settings.invalidRecoveryFormat'));
      return;
    }
    setSyncBusy(true);
    try {
      await unlockDeviceForSync(syncUnlockCode);
      setShowSyncUnlock(false);
      setSyncUnlockCode('');
      await refresh();
      toast(t('settings.syncUnlocked'));
    } catch (err) {
      toast(
        err instanceof Error ? err.message : t('settings.recoveryMismatch'),
      );
    } finally {
      setSyncBusy(false);
    }
  };

  const doLockSync = async () => {
    await lockDeviceSync();
    setShowSyncUnlock(false);
    setSyncUnlockCode('');
    await refresh();
    toast(t('settings.syncLocked'));
  };

  const askNotify = async () => {
    const perm = await requestChaseNotificationPermission();
    setNotifPerm(perm === 'unsupported' ? 'unsupported' : perm);
    if (perm === 'granted') toast(t('settings.chaseNotifyGranted'));
    else if (perm === 'denied') toast(t('settings.chaseNotifyDenied'));
    else if (perm === 'unsupported') toast(t('settings.chaseNotifyUnsupported'));
  };

  const doRestoreCustomer = async (c: Customer) => {
    await restoreCustomer(c.id);
    notifyChanged();
    await refresh();
    toast(t('settings.customerRestored', { name: c.name }));
  };

  const initial = name.trim().charAt(0).toUpperCase() || 'B';
  const lastCloudLabel = lastCloudAt
    ? t('settings.cloudLast', {
        when: new Date(lastCloudAt).toLocaleString(deviceLocale()),
      })
    : t('settings.cloudEncrypted');

  return (
    <div class="app-shell">
      <header class="topbar">
        <BackButton fallback="/" />
        <h1>{t('settings.title')}</h1>
        <StatusBadge />
      </header>
      <main class="main settings-main">
        <section
          class={`shop-soft-hero${pro ? ' active' : ''}`}
          aria-label={t('settings.yourShop')}
        >
          <div class="shop-soft-row">
            <div class="shop-soft-avatar" aria-hidden="true">
              {initial}
            </div>
            <div class="shop-soft-text">
              <div class="shop-soft-kicker">{t('settings.yourShop')}</div>
              <div class="shop-soft-name">{name.trim() || t('settings.yourShop')}</div>
              <div class="shop-soft-meta">
                <span class={pro ? 'plan-pill plan-pill-pro' : 'plan-pill'}>
                  {entLabel}
                </span>
                {expLabel ? <span>{expLabel}</span> : null}
              </div>
            </div>
          </div>
        </section>

        <div class="settings-group-label">{t('settings.shop')}</div>
        <form class="settings-group card" onSubmit={save}>
          <div class="field" style={{ marginBottom: 0 }}>
            <label for="shop">{t('settings.shopName')}</label>
            <input
              id="shop"
              class="input"
              value={name}
              maxlength={80}
              autocomplete="organization"
              onInput={(e) => setName((e.target as HTMLInputElement).value)}
            />
          </div>
          <button class="btn btn-primary save-shop-btn" type="submit" disabled={busy}>
            {t('settings.saveShopName')}
          </button>
        </form>

        <div class="settings-group card">
          <div class="field" style={{ marginBottom: 0 }}>
            <label for="shop-currency">{t('settings.currency')}</label>
            <select
              id="shop-currency"
              class="input"
              value={getCurrency()}
              onChange={(e) => void changeCurrency((e.target as HTMLSelectElement).value)}
            >
              <CurrencyOptions />
            </select>
            <div class="hint">{t('settings.currencyHint')}</div>
          </div>
        </div>

        <div class="settings-group-label">{t('settings.language')}</div>
        <div class="settings-group card settings-list" role="radiogroup" aria-label={t('settings.language')}>
          {LOCALE_OPTIONS.map((opt) => {
            const on = locale === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                class="settings-row"
                role="radio"
                aria-checked={on}
                onClick={() => changeLanguage(opt.id)}
              >
                <span class="settings-row-icon" aria-hidden="true">
                  🌐
                </span>
                <span class="settings-row-body">
                  <span class="settings-row-title">{opt.nativeName}</span>
                </span>
                <span class="settings-row-trail">
                  <span class={on ? 'status-dot on' : 'status-dot'} />
                  {on ? t('common.on') : ''}
                </span>
              </button>
            );
          })}
        </div>


        <div class="settings-group-label">{t('settings.payMe')}</div>
        <div class="settings-group card settings-list">
          <button
            type="button"
            class="settings-row"
            onClick={() => navigate('/pay-details')}
          >
            <span class="settings-row-icon" aria-hidden="true">
              {currencySymbol()}
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.payMe')}</span>
              <span class="settings-row-sub">
                {paySubtitle || t('settings.payMeSubSetup')}
              </span>
            </span>
            <span class="settings-row-trail">
              {payConfigured ? '' : t('settings.payMeSubSetup')}
              <span class="chev" aria-hidden="true">
                ›
              </span>
            </span>
          </button>
        </div>

        <div class="settings-group-label">{t('settings.chaseReminders')}</div>
        <div class="settings-group card settings-list">
          <button
            type="button"
            class="settings-row"
            onClick={toggleChaseDaily}
          >
            <span class="settings-row-icon" aria-hidden="true">
              📣
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.chaseDaily')}</span>
              <span class="settings-row-sub">{t('settings.chaseDailySub')}</span>
            </span>
            <span class="settings-row-trail">
              <span class={chaseEnabled ? 'status-dot on' : 'status-dot'} />
              {chaseEnabled ? t('common.on') : t('common.off')}
            </span>
          </button>
          <div class="settings-row-panel chase-time-panel">
            <div class="field" style={{ marginBottom: 8 }}>
              <label for="chase-time">{t('settings.chaseTime')}</label>
              <input
                id="chase-time"
                class="input"
                type="time"
                value={chaseTime}
                onChange={(e) =>
                  onChaseTime((e.target as HTMLInputElement).value)
                }
              />
              <p class="muted" style={{ margin: '6px 0 0', fontSize: '0.8rem' }}>
                {t('settings.chaseTimeHint')}
              </p>
            </div>
            {chaseEnabled && notifPerm !== 'unsupported' && (
              <button
                type="button"
                class="btn btn-secondary"
                disabled={notifPerm === 'granted'}
                onClick={askNotify}
              >
                {notifPerm === 'granted'
                  ? t('settings.chaseNotifyGranted')
                  : t('settings.chaseNotifyAsk')}
              </button>
            )}
          </div>
        </div>

        <div class="settings-group-label">{t('settings.sharing')}</div>
        <div class="settings-group card settings-list">
          <button
            type="button"
            class="settings-row"
            role="switch"
            aria-checked={footerOn}
            onClick={() => {
              const next = !footerOn;
              setBrandFooterEnabled(next);
              setFooterOn(next);
            }}
          >
            <span class="settings-row-icon" aria-hidden="true">
              ✍
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('growth.footerToggle')}</span>
              <span class="settings-row-sub">{t('growth.footerToggleSub')}</span>
            </span>
            <span class="settings-row-trail">
              <span class={footerOn ? 'status-dot on' : 'status-dot'} />
              {footerOn ? t('common.on') : t('common.off')}
            </span>
          </button>
          <button type="button" class="settings-row" onClick={openInviteWhatsApp}>
            <span class="settings-row-icon" aria-hidden="true">
              🤝
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('growth.inviteTitle')}</span>
              <span class="settings-row-sub">{t('growth.inviteSub')}</span>
            </span>
            <span class="settings-row-trail">
              <span class="chev" aria-hidden="true">
                ›
              </span>
            </span>
          </button>
        </div>

        <div class="settings-group-label">{t('settings.planExport')}</div>
        <div class="settings-group card settings-list">
          <button
            type="button"
            class="settings-row"
            onClick={() => navigate('/settings/pro')}
          >
            <span class="settings-row-icon" aria-hidden="true">
              ★
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.proTitle')}</span>
              <span class="settings-row-sub">
                {trial.state === 'active'
                  ? trial.daysLeft === 1
                    ? t('pro.trialOneDayLeft')
                    : t('pro.trialDaysLeft', { n: trial.daysLeft })
                  : trial.state === 'ended' && !pro
                    ? t('pro.trialEndedTitle')
                    : pro
                      ? t('settings.proSubPro')
                      : t('settings.proSubFree')}
              </span>
            </span>
            <span class="settings-row-trail">
              {pro ? t('common.pro') : t('common.free')}
              <span class="chev" aria-hidden="true">
                ›
              </span>
            </span>
          </button>
          <a
            class="settings-row"
            href={STRIPE_BILLING_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span class="settings-row-icon" aria-hidden="true">
              ⚙
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('pro.manageBilling')}</span>
              <span class="settings-row-sub">{t('pro.manageBillingSub')}</span>
            </span>
            <span class="settings-row-trail">
              <span class="chev" aria-hidden="true">
                ↗
              </span>
            </span>
          </a>
          <button type="button" class="settings-row" onClick={doCsv}>
            <span class="settings-row-icon" aria-hidden="true">
              ⬇
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.exportCsv')}</span>
              <span class="settings-row-sub">
                {pro ? t('settings.exportCsvSubPro') : t('settings.exportCsvSubFree')}
              </span>
            </span>
            <span class="settings-row-trail">
              {pro ? '' : t('common.pro')}
              <span class="chev" aria-hidden="true">
                ›
              </span>
            </span>
          </button>
        </div>

        <div class="settings-group-label">{t('settings.security')}</div>
        <div class="settings-group card settings-list">
          <button
            type="button"
            class="settings-row"
            onClick={() => {
              if (hasPin) {
                removePin();
              } else {
                setShowPinForm((v) => !v);
              }
            }}
          >
            <span class="settings-row-icon" aria-hidden="true">
              🔒
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.pinLock')}</span>
              <span class="settings-row-sub">
                {hasPin ? t('settings.pinOn') : t('settings.pinOff')}
              </span>
            </span>
            <span class="settings-row-trail">
              <span class={hasPin ? 'status-dot on' : 'status-dot'} />
              {hasPin ? t('common.on') : t('common.off')}
            </span>
          </button>
          {showPinForm && !hasPin && (
            <div class="settings-row-panel">
              <div class="field">
                <label for="pin">{t('settings.newPin')}</label>
                <input
                  id="pin"
                  class="input"
                  inputMode="numeric"
                  maxlength={4}
                  value={pinInput}
                  placeholder="••••"
                  autocomplete="off"
                  onInput={(e) => {
                    const v = (e.target as HTMLInputElement).value
                      .replace(/\D/g, '')
                      .slice(0, 4);
                    setPinInput(v);
                  }}
                />
              </div>
              <div class="btn-row" style={{ marginTop: 0 }}>
                <button class="btn btn-secondary" type="button" onClick={savePin}>
                  {t('settings.enablePin')}
                </button>
                <button
                  class="btn btn-ghost"
                  type="button"
                  onClick={() => {
                    setShowPinForm(false);
                    setPinInput('');
                  }}
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
          <button
            type="button"
            class="settings-row pin-delete-row"
            role="switch"
            aria-checked={pinBeforeDelete}
            aria-disabled={!hasPin}
            onClick={togglePinBeforeDelete}
          >
            <span class="settings-row-icon" aria-hidden="true">
              🗑️
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.pinBeforeDelete')}</span>
              <span class="settings-row-sub">
                {hasPin ? t('settings.pinBeforeDeleteSub') : t('settings.pinBeforeDeleteNeedPin')}
              </span>
            </span>
            <span class="settings-row-trail">
              <span class={pinBeforeDelete ? 'status-dot on' : 'status-dot'} />
              {pinBeforeDelete ? t('common.on') : t('common.off')}
            </span>
          </button>
        </div>

        <div class="settings-group-label">{t('settings.backup')}</div>
        <div class="settings-group card settings-list">
          <button type="button" class="settings-row" onClick={doExport}>
            <span class="settings-row-icon" aria-hidden="true">
              💾
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.exportBackup')}</span>
              <span class="settings-row-sub">{t('settings.exportBackupSub')}</span>
            </span>
            <span class="settings-row-trail">
              <span class="chev" aria-hidden="true">
                ›
              </span>
            </span>
          </button>
          <button
            type="button"
            class="settings-row"
            onClick={() => fileRef.current?.click()}
          >
            <span class="settings-row-icon" aria-hidden="true">
              ↩
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.restoreBackup')}</span>
              <span class="settings-row-sub">{t('settings.restoreBackupSub')}</span>
            </span>
            <span class="settings-row-trail">
              <span class="chev" aria-hidden="true">
                ›
              </span>
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            class="sr-only"
            tabIndex={-1}
            aria-label={t('settings.importBackupFile')}
            onChange={(e) => {
              const f = (e.target as HTMLInputElement).files?.[0];
              if (f) doImport(f);
              (e.target as HTMLInputElement).value = '';
            }}
          />
          <button
            type="button"
            class="settings-row"
            disabled={cloudBusy}
            onClick={onCloudBackupRow}
          >
            <span class="settings-row-icon" aria-hidden="true">
              ☁
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">
                {cloudEnabled ? t('settings.backupNow') : t('settings.cloudBackup')}
              </span>
              <span class="settings-row-sub">
                {pro
                  ? cloudEnabled
                    ? lastCloudLabel
                    : t('settings.cloudEnableSub')
                  : t('settings.proFeature')}
              </span>
            </span>
            <span class="settings-row-trail">
              {pro ? (cloudEnabled ? t('common.on') : '') : t('common.pro')}
              <span class="chev" aria-hidden="true">
                ›
              </span>
            </span>
          </button>
          {showCloudEnable && (
            <div class="settings-row-panel">
              <p class="muted" style={{ marginTop: 0, fontSize: '0.85rem' }}>
                {t('settings.recoveryCodeHelp')}
              </p>
              <div
                class="input"
                style={{
                  fontFamily: 'ui-monospace, monospace',
                  fontSize: '0.8rem',
                  wordBreak: 'break-all',
                  userSelect: 'all',
                }}
              >
                {formatRecoveryCode(pendingRecoveryCode)}
              </div>
              <div class="btn-row" style={{ marginTop: 8 }}>
                <button
                  class="btn btn-secondary"
                  type="button"
                  onClick={copyRecoveryCode}
                >
                  {t('settings.copyCode')}
                </button>
                <button
                  class="btn btn-primary"
                  type="button"
                  disabled={cloudBusy}
                  onClick={confirmCloudEnable}
                >
                  {cloudBusy ? t('settings.uploading') : t('settings.iSavedIt')}
                </button>
                <button
                  class="btn btn-ghost"
                  type="button"
                  disabled={cloudBusy}
                  onClick={cancelCloudEnable}
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
          <button
            type="button"
            class="settings-row"
            disabled={cloudBusy}
            onClick={() => {
              if (!proGateCloud()) return;
              if (!online) {
                toast(t('settings.offlineRestoreCloud'));
                return;
              }
              setShowCloudRestore((v) => !v);
              setShowCloudEnable(false);
            }}
          >
            <span class="settings-row-icon" aria-hidden="true">
              ☁↩
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.restoreFromCloud')}</span>
              <span class="settings-row-sub">
                {pro ? t('settings.restoreFromCloudSub') : t('settings.proFeature')}
              </span>
            </span>
            <span class="settings-row-trail">
              {pro ? '' : t('common.pro')}
              <span class="chev" aria-hidden="true">
                {showCloudRestore ? '˅' : '›'}
              </span>
            </span>
          </button>
          {showCloudRestore && (
            <div class="settings-row-panel">
              <div class="field">
                <label for="recovery">{t('settings.recoveryCode')}</label>
                <input
                  id="recovery"
                  class="input"
                  value={restoreCode}
                  placeholder="XXXX-XXXX-XXXX-XXXX-…"
                  autocomplete="off"
                  autocapitalize="characters"
                  onInput={(e) =>
                    setRestoreCode((e.target as HTMLInputElement).value)
                  }
                />
              </div>
              <div class="btn-row" style={{ marginTop: 0 }}>
                <button
                  class="btn btn-primary"
                  type="button"
                  disabled={cloudBusy}
                  onClick={doCloudRestore}
                >
                  {cloudBusy
                    ? t('settings.restoring')
                    : t('settings.downloadRestore')}
                </button>
                <button
                  class="btn btn-ghost"
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => {
                    setShowCloudRestore(false);
                    setRestoreCode('');
                  }}
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
          <button
            type="button"
            class="settings-row"
            disabled={cloudBusy}
            onClick={openCloudDelete}
          >
            <span class="settings-row-icon" aria-hidden="true">
              🗑
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.cloudDelete')}</span>
              <span class="settings-row-sub">{t('settings.cloudDeleteSub')}</span>
            </span>
            <span class="settings-row-trail">
              <span class="chev" aria-hidden="true">
                {showCloudDelete ? '˅' : '›'}
              </span>
            </span>
          </button>
          {showCloudDelete && (
            <div class="settings-row-panel">
              <p class="muted" style={{ marginTop: 0, fontSize: '0.85rem' }}>
                {t('settings.cloudDeleteBody')}
              </p>
              {!deleteHasCode && (
                <div class="field">
                  <label for="delete-recovery">{t('settings.recoveryCode')}</label>
                  <input
                    id="delete-recovery"
                    class="input"
                    value={deleteCode}
                    placeholder="XXXX-XXXX-XXXX-XXXX-…"
                    autocomplete="off"
                    autocapitalize="characters"
                    onInput={(e) => setDeleteCode((e.target as HTMLInputElement).value)}
                  />
                </div>
              )}
              <div class="btn-row" style={{ marginTop: 0 }}>
                <button
                  class="btn btn-danger"
                  type="button"
                  disabled={cloudBusy}
                  onClick={doCloudDelete}
                >
                  {cloudBusy ? t('settings.cloudDeleting') : t('settings.cloudDeleteButton')}
                </button>
                <button
                  class="btn btn-ghost"
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => {
                    setShowCloudDelete(false);
                    setDeleteCode('');
                  }}
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
        </div>

        <div class="settings-group-label">{t('settings.removedCustomers')}</div>
        <div class="settings-group card settings-list">
          <button
            type="button"
            class="settings-row"
            disabled={removed.length === 0}
            onClick={() => setShowRemoved((v) => !v)}
          >
            <span class="settings-row-icon" aria-hidden="true">
              ♻
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.removedCustomers')}</span>
              <span class="settings-row-sub">
                {removed.length
                  ? t('settings.removedCustomersSub', { n: removed.length })
                  : t('settings.removedNone')}
              </span>
            </span>
            <span class="settings-row-trail">
              <span class="chev" aria-hidden="true">
                {showRemoved ? '˅' : '›'}
              </span>
            </span>
          </button>
          {showRemoved &&
            removed.map((c) => (
              <div class="settings-row-panel removed-row" key={c.id}>
                <span class="removed-name">
                  {c.name}
                  {c.phone ? <span class="muted"> · {c.phone}</span> : null}
                </span>
                <button
                  type="button"
                  class="btn btn-secondary removed-restore"
                  onClick={() => doRestoreCustomer(c)}
                >
                  {t('settings.restore')}
                </button>
              </div>
            ))}
        </div>

        <div class="settings-group-label" ref={feedbackRef}>{t('settings.feedback')}</div>
        <div class="settings-group card settings-list">
          <button
            type="button"
            class="settings-row"
            onClick={() => setShowFeedback((v) => !v)}
          >
            <span class="settings-row-icon" aria-hidden="true">
              💬
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.sendFeedback')}</span>
              <span class="settings-row-sub">{t('settings.whatBroke')}</span>
            </span>
            <span class="settings-row-trail">
              <span class="chev" aria-hidden="true">
                {showFeedback ? '˅' : '›'}
              </span>
            </span>
          </button>
          {showFeedback && (
            <div class="settings-row-panel">
              <div class="chip-row" role="group" aria-label={t('settings.feedbackTopics')}>
                {FEEDBACK_TOPICS.map((topic) => {
                  const on = feedbackTopics.includes(topic.id);
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      class={on ? 'chip on' : 'chip'}
                      aria-pressed={on}
                      onClick={() => toggleFeedbackTopic(topic.id)}
                    >
                      {feedbackLabel(topic.id)}
                    </button>
                  );
                })}
              </div>
              <div class="field">
                <label for="feedback-note">{t('settings.whatBrokeOptional')}</label>
                <textarea
                  id="feedback-note"
                  class="input"
                  rows={3}
                  maxlength={500}
                  value={feedbackNote}
                  placeholder={t('settings.feedbackPlaceholder')}
                  onInput={(e) =>
                    setFeedbackNote((e.target as HTMLTextAreaElement).value)
                  }
                />
              </div>
              <div class="btn-row" style={{ marginTop: 0 }}>
                <button
                  class="btn btn-primary"
                  type="button"
                  onClick={sendFeedbackWhatsApp}
                >
                  {t('settings.sendWhatsApp')}
                </button>
                <button
                  class="btn btn-secondary"
                  type="button"
                  onClick={copyFeedbackMessage}
                >
                  {t('common.copy')}
                </button>
              </div>
            </div>
          )}
        </div>

        <div class="settings-group-label">{t('settings.devicesSync')}</div>
        <div class="settings-group card settings-list">
          <div class="settings-row" style={{ cursor: 'default' }}>
            <span class="settings-row-icon" aria-hidden="true">
              📱
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.devicesSync')}</span>
              <span class="settings-row-sub">
                {!pro
                  ? t('settings.syncPro')
                  : !cloudEnabled
                    ? t('settings.syncNeedCloud')
                    : [
                        syncUnlocked
                          ? t('settings.syncStatusUnlocked')
                          : t('settings.syncStatusLocked'),
                        lastCloudAt
                          ? t('settings.syncLast', {
                              when: new Date(lastCloudAt).toLocaleString(deviceLocale()),
                            })
                          : t('settings.syncNever'),
                        syncPendingLocal
                          ? t('settings.syncPendingYes')
                          : t('settings.syncPendingNo'),
                      ].join(' · ')}
              </span>
            </span>
            <span class="settings-row-trail">
              {pro && cloudEnabled ? (
                <span class={syncUnlocked ? 'status-dot on' : 'status-dot'} />
              ) : pro ? (
                ''
              ) : (
                t('common.pro')
              )}
            </span>
          </div>
          {pro && cloudEnabled && (
            <div class="settings-row-panel">
              <p class="muted" style={{ marginTop: 0, fontSize: '0.85rem' }}>
                {t('settings.syncHelp')}
              </p>
              <div class="btn-row" style={{ marginTop: 0, flexWrap: 'wrap' }}>
                <button
                  class="btn btn-primary"
                  type="button"
                  disabled={syncBusy || cloudBusy}
                  onClick={doSyncNow}
                >
                  {syncBusy ? t('settings.syncing') : t('settings.syncNow')}
                </button>
                {syncUnlocked ? (
                  <button
                    class="btn btn-secondary"
                    type="button"
                    disabled={syncBusy}
                    onClick={doLockSync}
                  >
                    {t('settings.syncLock')}
                  </button>
                ) : (
                  <button
                    class="btn btn-secondary"
                    type="button"
                    disabled={syncBusy}
                    onClick={() => setShowSyncUnlock((v) => !v)}
                  >
                    {t('settings.syncUnlock')}
                  </button>
                )}
              </div>
              {showSyncUnlock && !syncUnlocked && (
                <div class="field" style={{ marginTop: 12 }}>
                  <label for="sync-unlock">{t('settings.recoveryCode')}</label>
                  <input
                    id="sync-unlock"
                    class="input"
                    value={syncUnlockCode}
                    placeholder="XXXX-XXXX-XXXX-XXXX-…"
                    autocomplete="off"
                    autocapitalize="characters"
                    onInput={(e) =>
                      setSyncUnlockCode((e.target as HTMLInputElement).value)
                    }
                  />
                  <div class="btn-row" style={{ marginTop: 8 }}>
                    <button
                      class="btn btn-primary"
                      type="button"
                      disabled={syncBusy}
                      onClick={confirmUnlockSync}
                    >
                      {t('settings.syncUnlock')}
                    </button>
                    <button
                      class="btn btn-ghost"
                      type="button"
                      disabled={syncBusy}
                      onClick={() => {
                        setShowSyncUnlock(false);
                        setSyncUnlockCode('');
                      }}
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div class="settings-group-label">{t('settings.about')}</div>
        <div class="settings-group card settings-list">
          {InstallRow && <InstallRow />}
          <a class="settings-row" href={`mailto:${SUPPORT_EMAIL}?subject=BashiBook%20help`}>
            <span class="settings-row-icon" aria-hidden="true">
              ?
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.help')}</span>
              <span class="settings-row-sub">{SUPPORT_EMAIL}</span>
            </span>
            <span class="settings-row-trail">
              <span class="chev" aria-hidden="true">
                ›
              </span>
            </span>
          </a>
          <a class="settings-row" href="/help">
            <span class="settings-row-icon" aria-hidden="true">
              📖
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.helpFaq')}</span>
              <span class="settings-row-sub">{t('settings.helpFaqSub')}</span>
            </span>
            <span class="settings-row-trail">
              <span class="chev" aria-hidden="true">
                ›
              </span>
            </span>
          </a>
          <button type="button" class="settings-row" onClick={() => navigate('/privacy')}>
            <span class="settings-row-icon" aria-hidden="true">
              🛡
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.privacy')}</span>
              <span class="settings-row-sub">{t('settings.privacySub')}</span>
            </span>
            <span class="settings-row-trail">
              <span class="chev" aria-hidden="true">
                ›
              </span>
            </span>
          </button>
          <div class="settings-row" style={{ cursor: 'default' }}>
            <span class="settings-row-icon" aria-hidden="true">
              ℹ
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('settings.version')}</span>
              <span class="settings-row-sub">
                BashiBook v{APP_VERSION}
                {APP_BUILD ? ` · ${APP_BUILD}` : ''}
              </span>
            </span>
          </div>
        </div>

        <div class="settings-group-label">{t('settings.account')}</div>
        <div class="settings-group card settings-list">
          <button
            type="button"
            class="settings-row settings-row-danger"
            onClick={() => setShowLogout(true)}
          >
            <span class="settings-row-icon" aria-hidden="true">
              ⎋
            </span>
            <span class="settings-row-body">
              <span class="settings-row-title">{t('logout.title')}</span>
              <span class="settings-row-sub">{t('logout.sub')}</span>
            </span>
            <span class="settings-row-trail">
              <span class="chev" aria-hidden="true">
                ›
              </span>
            </span>
          </button>
        </div>

        <p class="settings-about muted">
          {t('settings.aboutLine1', { lang: localeNativeName(locale) })}
          <br />
          {t('settings.aboutLine2')}
          {t('settings.aboutTip') ? (
            <>
              <br />
              {t('settings.aboutTip')}
            </>
          ) : null}
        </p>
      </main>
      {showLogout && (
        <LogoutSheet
          cloudEnabled={cloudEnabled}
          hasPin={hasPin}
          onClose={() => setShowLogout(false)}
          onKeep={async () => {
            await signOutKeepData();
            setShowLogout(false);
            toast(t('logout.done'));
            onLoggedOut?.('keep');
          }}
          onErase={async (download) => {
            await signOutAndErase({ download });
            setShowLogout(false);
            onLoggedOut?.('erase');
          }}
        />
      )}
    </div>
  );
}
