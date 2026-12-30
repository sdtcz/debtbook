import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useLocale } from '../hooks/useLocale';
import type { ToastAction } from '../hooks/useToast';
import { qa } from '../i18n/quickAddStrings';
import {
  addEntry,
  dueAtForCreditSale,
  getCustomerBalance,
  listCustomers,
  setCustomerDueAt,
  softDeleteCustomer,
  softDeleteEntry,
  upsertCustomer,
} from '../db/repo';
import { notifyChanged } from './StatusBadge';
import { fromLocalDateInput, toLocalDateInput } from '../lib/localDate';
import { formatDueWeekday, formatDueWeekdayDate } from '../lib/dueDateFormat';
import { currencySymbol, formatMoney, parseAmount } from '../lib/money';
import { matchCustomers, parseQuickAdd, type QaCustomer, type TokenKind } from '../lib/quickAdd';
import type { Customer } from '../lib/types';

interface Props {
  onClose: () => void;
  toast: (msg: string, opts?: { ms?: number; action?: ToastAction }) => void;
}

const dayStart = (offset: number): number => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
// App language aware: Hausa / Yoruba use the day/month tables (lib/dueDateFormat), English the phone locale.
const wk = (t: number): string => formatDueWeekday(t);
const dayLong = (t: number): string => formatDueWeekdayDate(t);
const groupDigits = (kobo: number): string =>
  (kobo / 100).toLocaleString('en-US', { maximumFractionDigits: 2, useGrouping: true });

/**
 * Quick-add confirm sheet. One plain line in, proposed fields out. The parser only proposes: nothing
 * touches the book until Save, and Save needs a customer name and an amount.
 */
export function QuickAddSheet({ onClose, toast }: Props) {
  const { t } = useLocale();
  const [text, setText] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  // Fields the user edited by hand win over the parse until they type a new line.
  const [ovName, setOvName] = useState<string | undefined>();
  const [ovItems, setOvItems] = useState<string | undefined>();
  const [ovAmount, setOvAmount] = useState<string | undefined>();
  const [ovDue, setOvDue] = useState<number | null | undefined>();
  const [dateOpen, setDateOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listCustomers().then(setCustomers).catch(() => setCustomers([]));
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const qc: QaCustomer[] = customers;
  const parsed = useMemo(() => parseQuickAdd(text, { customers: qc }), [text, customers]);
  const hasText = text.trim().length > 0;

  const name = ovName ?? parsed.customerName;
  // A hand-typed name attaches to an existing customer only on a whole-name match.
  const match = ovName === undefined ? parsed.match : matchCustomers(ovName, qc);
  const existing = ovName === undefined ? match.kind !== 'none' : match.exactName;
  const picked = existing ? match.customer : null;
  const isNew = !!name.trim() && !picked;
  const items = ovItems ?? parsed.items;
  const amountStr = ovAmount ?? (parsed.amountKobo ? groupDigits(parsed.amountKobo) : '');
  const amountKobo = parseAmount(amountStr);
  const amountOk = amountKobo !== null && amountKobo > 0;
  const dueAt = ovDue !== undefined ? ovDue : parsed.dueAt;
  const canSave = !!name.trim() && amountOk && !busy;
  const sym = currencySymbol();

  const chips = [
    { at: dayStart(0), label: t('reports.today') },
    { at: dayStart(1), label: t('entry.dueTomorrow') },
    {
      at: parsed.dueKind === 'weekday' && parsed.dueAt ? parsed.dueAt : dayStart(3),
      label: wk(parsed.dueKind === 'weekday' && parsed.dueAt ? parsed.dueAt : dayStart(3)),
    },
  ];
  const pickActive = dateOpen || (dueAt !== null && !chips.some((c) => c.at === dueAt));

  const banner = !hasText
    ? null
    : parsed.warnings.includes('no-amount') && ovAmount === undefined
      ? qa('qa.warnAmount')
      : parsed.warnings.includes('no-name') && ovName === undefined
        ? qa('qa.warnName')
        : ovName === undefined && parsed.warnings.includes('check-customer')
          ? qa('qa.warnCheck')
          : parsed.warnings.includes('extra-words') && ovDue === undefined
            ? qa('qa.warnExtra')
            : null;

  const onText = (v: string) => {
    setText(v);
    setOvName(undefined);
    setOvItems(undefined);
    setOvAmount(undefined);
    setOvDue(undefined);
    setDateOpen(false);
    setError(null);
  };

  const save = async (e: Event) => {
    e.preventDefault();
    if (!canSave || amountKobo === null) return;
    setBusy(true);
    setError(null);
    let created: Customer | null = null;
    try {
      let customer: Customer | undefined = picked ? customers.find((c) => c.id === picked.id) : undefined;
      let balanceBefore = 0;
      if (customer) {
        balanceBefore = (await getCustomerBalance(customer.id)).balanceKobo;
        if (customer.creditLimitKobo && balanceBefore + amountKobo > customer.creditLimitKobo) {
          const ok = confirm(
            t('entry.creditLimitWarn', {
              limit: formatMoney(customer.creditLimitKobo),
              wouldBe: formatMoney(balanceBefore + amountKobo),
            }),
          );
          if (!ok) {
            setBusy(false);
            return;
          }
        }
      } else {
        customer = await upsertCustomer({ name: name.trim() }); // only now is the new customer written
        created = customer;
      }
      const entry = await addEntry({
        customerId: customer.id,
        type: 'credit',
        amountKobo,
        note: items.trim() || undefined,
      });
      const nextDue = dueAtForCreditSale({
        pickedDueAt: dueAt,
        existingDueAt: customer.dueAt,
        balanceBeforeKobo: balanceBefore,
      });
      if (nextDue !== undefined) await setCustomerDueAt(customer.id, nextDue);
      notifyChanged();
      const madeCustomer = created;
      toast(qa('qa.saved', { name: customer.name }), {
        ms: 10000,
        action: {
          label: t('common.undo'),
          onClick: async () => {
            await softDeleteEntry(entry.id);
            if (madeCustomer) await softDeleteCustomer(madeCustomer.id);
            notifyChanged();
            toast(t('entry.undone'));
          },
        },
      });
      onClose();
    } catch (err) {
      if (created) await softDeleteCustomer(created.id).catch(() => undefined);
      setError(err instanceof Error && err.message ? err.message : qa('qa.saveFailed'));
      setBusy(false);
    }
  };

  const kindClass: Record<TokenKind, string> = {
    name: 'qa-tok-name',
    items: 'qa-tok-items',
    amount: 'qa-tok-amount',
    date: 'qa-tok-date',
  };

  return (
    <div class="qa-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form class="qa-sheet" role="dialog" aria-modal="true" aria-labelledby="qa-title" onSubmit={save}>
        <div class="qa-handle" aria-hidden="true" />
        <div class="qa-head">
          <div class="qa-head-text">
            <h2 id="qa-title">{qa('qa.title')}</h2>
            <p>{qa('qa.sub')}</p>
          </div>
          <button type="button" class="qa-close" aria-label={qa('qa.close')} onClick={onClose}>
            ×
          </button>
        </div>

        <div class="qa-body">
        <label class="qa-label" for="qa-say">
          {qa('qa.inputLabel')}
        </label>
        <input
          id="qa-say"
          ref={inputRef}
          class="input qa-say"
          type="text"
          enterkeyhint="done"
          autocomplete="off"
          autocapitalize="sentences"
          placeholder={qa('qa.placeholder')}
          value={text}
          onInput={(e) => onText((e.target as HTMLInputElement).value)}
        />

        {!hasText && <p class="qa-note">{qa('qa.hintEmpty')}</p>}

        {hasText && (
          <>
            {parsed.tokens.length > 0 && (
              <p class="qa-read" aria-live="polite">
                <span class="qa-read-label">{qa('qa.readAs')}</span>
                {parsed.tokens.map((k) => (
                  <mark key={k.start} class={`qa-tok ${kindClass[k.kind]}`}>
                    {k.text}
                  </mark>
                ))}
              </p>
            )}
            {banner ? (
              <p class="qa-warn" role="status">
                <span aria-hidden="true">!</span>
                {banner}
              </p>
            ) : (
              <p class="qa-ok">{qa('qa.readOk')}</p>
            )}

            <div class="field qa-field">
              <label for="qa-name">
                {qa('qa.customer')}
                {isNew && <span class="qa-new">{qa('qa.new')}</span>}
              </label>
              <input
                id="qa-name"
                class={`input${!name.trim() ? ' qa-needs' : ''}`}
                value={name}
                autocomplete="off"
                onInput={(e) => setOvName((e.target as HTMLInputElement).value)}
              />
              {isNew && <div class="hint qa-hint">{qa('qa.newHint')}</div>}
              {!isNew && picked && <div class="hint qa-hint">{qa('qa.inBook')}</div>}
              {!name.trim() && <div class="hint qa-hint qa-hint-warn">{qa('qa.nameNeeded')}</div>}
              {ovName === undefined && parsed.match.kind === 'multi' && (
                <div class="qa-pick">
                  <span class="hint qa-hint">{qa('qa.pickOne')}</span>
                  <div class="chip-row">
                    {parsed.match.matches.slice(0, 4).map((c) => (
                      <button key={c.id} type="button" class="chip" onClick={() => setOvName(c.name)}>
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div class="field qa-field">
              <label for="qa-items">{qa('qa.items')}</label>
              <input
                id="qa-items"
                class="input"
                value={items}
                maxlength={120}
                autocomplete="off"
                onInput={(e) => setOvItems((e.target as HTMLInputElement).value)}
              />
            </div>

            <div class="field qa-field">
              <label for="qa-amount">{qa('qa.amount', { sym })}</label>
              <input
                id="qa-amount"
                class={`input${!amountOk ? ' qa-needs' : ''}`}
                inputMode="decimal"
                autocomplete="off"
                placeholder={qa('qa.amountPlaceholder')}
                value={amountStr}
                onInput={(e) => {
                  const raw = (e.target as HTMLInputElement).value;
                  if (raw === '' || /^[\d,]*\.?\d{0,2}k?$/i.test(raw)) setOvAmount(raw);
                }}
              />
              <div class={`hint qa-hint${!amountOk ? ' qa-hint-warn' : ''}`}>
                {qa(amountOk ? 'qa.amountHint' : 'qa.amountNeeded', { sym })}
              </div>
            </div>

            <fieldset class="field due-picker qa-field">
              <legend>{t('entry.willPayOn')}</legend>
              <div class="due-chips">
                {chips.map((c) => {
                  const active = !dateOpen && dueAt === c.at;
                  return (
                    <button
                      key={c.label + c.at}
                      type="button"
                      class={`due-chip${active ? ' active' : ''}`}
                      aria-pressed={active}
                      onClick={() => {
                        setDateOpen(false);
                        setOvDue(active ? null : c.at);
                      }}
                    >
                      {c.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  class={`due-chip${pickActive ? ' active' : ''}`}
                  aria-pressed={pickActive}
                  onClick={() => setDateOpen((o) => !o)}
                >
                  {t('entry.duePickDate')}
                </button>
              </div>
              {(dateOpen || pickActive) && (
                <input
                  type="date"
                  class="input due-date-input"
                  aria-label={t('entry.duePickDate')}
                  min={toLocalDateInput(Date.now())}
                  value={dueAt ? toLocalDateInput(dueAt) : ''}
                  onChange={(e) => setOvDue(fromLocalDateInput((e.target as HTMLInputElement).value))}
                />
              )}
              {dueAt && (
                <p class="due-preview">📅 {t('home.chipPaysOn', { day: dayLong(dueAt) })}</p>
              )}
            </fieldset>
          </>
        )}

        {error && <p class="form-error">{error}</p>}
        </div>

        <div class="qa-cta">
          <button type="submit" class="btn btn-primary" disabled={!canSave}>
            {busy ? qa('qa.saving') : qa('qa.save')}
          </button>
        </div>
      </form>
    </div>
  );
}
