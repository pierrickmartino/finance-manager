import { BASE_CURRENCY } from '@/server/services/fx/constants';
import type { Metadata } from 'next';
import Link from 'next/link';
import { FieldError } from '@/components/form';
import { CARD_CLASS, KEY_FIGURE_AMOUNT_CLASS, PAGE_TITLE_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { listAccountBalances, type AccountBalance } from '@/server/services/accounts/balances';
import {
  ACCOUNT_KIND_LABELS,
  ACCOUNT_KINDS,
  type AccountKind,
} from '@/server/services/accounts/input';
import { listSnapshotMismatches } from '@/server/services/balance-snapshots';
import { listBanks } from '@/server/services/banks';
import type { ServiceContext } from '@/server/services/context';
import { ServiceError } from '@/server/services/errors';
import { getRateStatus } from '@/server/services/fx';
import { swissToday } from '@/server/services/fx/dates';
import { AccountDetail, type EarlierBalance } from './account-detail';
import { AccountList } from './account-list';
import { NewAccountPanel } from './new-account-panel';
import { RateStatusNotice } from './rate-status';
import { SnapshotMismatches } from './snapshot-mismatches';
import {
  accountKindOf,
  accountsHref,
  balanceDates,
  filterByKind,
  invalidDateMessage,
  isFutureDate,
  NEW_ACCOUNT,
  selectAccount,
  totalChfMinor,
  totalLabel,
} from './view';

export const metadata: Metadata = { title: 'Accounts · Finance Manager' };

// On a touch screen the date, the kind and Show grow to 44px tall (ADR-0034).
const INPUT =
  'rounded-md border border-rule-strong bg-surface px-2 py-1 text-sm pointer-coarse:min-h-11';

interface AccountsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const param = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : undefined;

/** Balances on the requested date; on an invalid date, today's, with the error to show. */
async function loadBalances(
  ctx: ServiceContext,
  date: string,
): Promise<{ balances: AccountBalance[]; error: string | null }> {
  try {
    return { balances: await listAccountBalances(ctx, { date: date || undefined }), error: null };
  } catch (error: unknown) {
    if (!(error instanceof ServiceError)) throw error;
    return { balances: await listAccountBalances(ctx), error: error.message };
  }
}

/** The Account's balance on each of the earlier dates the detail pane compares with. */
async function loadEarlier(
  ctx: ServiceContext,
  accountId: string,
  date: string,
): Promise<EarlierBalance[]> {
  return Promise.all(
    balanceDates(date).map(async ({ label, date: on }) => {
      const balances = await listAccountBalances(ctx, { date: on });
      return { label, date: on, balance: balances.find((b) => b.account.id === accountId) };
    }),
  );
}

/**
 * Accounts (story 95, spec 43) as master / detail: the Accounts grouped by Bank on the left,
 * the selected one (`?account=`, else the first; `new` for the New Account form) on the right.
 * Balances are on `?date=`, today by default; `?kind=` narrows the list to one account kind.
 */
export default async function AccountsPage({ searchParams }: AccountsPageProps) {
  const ctx = await getServiceContext();
  const params = await searchParams;
  const requestedDate = param(params.date) ?? '';
  const kind = accountKindOf(param(params.kind));
  const today = swissToday();
  // Nothing is booked after today yet: a future date would show today's balances under its name.
  const isFuture = isFutureDate(requestedDate, today);
  const [{ balances: allBalances, error }, rateStatus, banks, mismatches, fmt] = await Promise.all([
    loadBalances(ctx, isFuture ? '' : requestedDate),
    getRateStatus(ctx),
    listBanks(ctx),
    listSnapshotMismatches(ctx),
    getFormatter(),
  ]);
  const shownDate = allBalances[0]?.date ?? (isFuture ? today : requestedDate);
  const dateError = isFuture
    ? `${fmt.date(requestedDate)} is still to come, so these are today's balances.`
    : error && invalidDateMessage(requestedDate);
  const balances = filterByKind(allBalances, kind);
  const selection = selectAccount(balances, param(params.account));
  const selected = selection.type === 'new' ? NEW_ACCOUNT : selection.row.account.id;
  const earlier = selection.type === 'account' ? await loadEarlier(ctx, selected, shownDate) : [];

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className={PAGE_TITLE_CLASS}>Accounts</h1>
          {balances.length > 0 && (
            <Total
              balances={balances}
              label={totalLabel(kind)}
              date={shownDate}
              isToday={shownDate === today}
              fmt={fmt}
            />
          )}
        </div>
        <DateForm
          shownDate={shownDate}
          requestedDate={requestedDate}
          selected={selection.type === 'account' ? selected : undefined}
          kind={kind}
          today={today}
          error={dateError}
        />
      </header>

      <RateStatusNotice status={rateStatus} fmt={fmt} />

      <SnapshotMismatches
        mismatches={mismatches}
        accounts={allBalances.map((balance) => balance.account)}
        fmt={fmt}
        showAccountNames
        today={today}
      />

      <div className="grid items-start gap-6 md:grid-cols-[18rem_minmax(0,1fr)] lg:grid-cols-[22rem_minmax(0,1fr)]">
        {balances.length > 0 ? (
          <AccountList
            balances={balances}
            selected={selected}
            date={requestedDate}
            kind={kind ?? undefined}
            mismatchedAccounts={new Set(mismatches.map((check) => check.accountId))}
            fmt={fmt}
          />
        ) : (
          <p className="text-sm text-muted">
            {kind ? `No ${ACCOUNT_KIND_LABELS[kind]} Accounts.` : 'No Accounts yet.'}
          </p>
        )}
        {selection.type === 'account' ? (
          // On a phone the list's rows open the Account itself, so the pane is left out there.
          <div className="hidden md:block">
            <AccountDetail
              key={selected}
              balance={selection.row}
              earlier={earlier}
              mismatches={mismatches.filter((check) => check.accountId === selected)}
              today={today}
              fmt={fmt}
            />
          </div>
        ) : banks.length > 0 ? (
          <NewAccountPanel banks={banks} date={requestedDate} />
        ) : (
          <p className={`${CARD_CLASS} p-5 text-sm text-muted`}>
            Create a{' '}
            <Link href="/banks" className="underline">
              Bank
            </Link>{' '}
            first, then add its Accounts here.
          </p>
        )}
      </div>
    </section>
  );
}

const TOTAL_LABEL_ID = 'accounts-total-label';

interface TotalProps {
  balances: AccountBalance[];
  /** "Net worth", or the total of the kind the list is narrowed to. */
  label: string;
  date: string;
  isToday: boolean;
  fmt: Formatter;
}

/**
 * The page's figure, drawn as Analytics' Key figures are: its name and when it stands, the CHF
 * total of the Accounts open on the date (in `negative` below zero), and what it leaves out. With
 * nothing to sum it shows a dash and says why, never CHF 0.00.
 */
function Total({ balances, label, date, isToday, fmt }: TotalProps) {
  const { amountMinor, missingRates, counted } = totalChfMinor(balances);
  return (
    <div role="group" aria-labelledby={TOTAL_LABEL_ID} className="flex flex-col gap-0.5">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span id={TOTAL_LABEL_ID} className="text-ink-soft">
          {label}
        </span>
        <span className="text-muted">{isToday ? 'Today' : `On ${fmt.date(date)}`}</span>
      </p>
      {counted > 0 ? (
        <p className={`${KEY_FIGURE_AMOUNT_CLASS} ${amountMinor < 0 ? 'text-negative' : ''}`}>
          {fmt.amount(amountMinor, { currency: BASE_CURRENCY })}
        </p>
      ) : (
        <p className={`${KEY_FIGURE_AMOUNT_CLASS} text-muted`}>
          <span aria-hidden="true">—</span>
          <span className="sr-only">No total</span>
        </p>
      )}
      {missingRates > 0 ? (
        <p className="text-sm text-warning">
          {missingRates} Account{missingRates === 1 ? '' : 's'} without an FX rate left out
        </p>
      ) : (
        counted === 0 && <p className="text-sm text-muted">No Account was open yet</p>
      )}
    </div>
  );
}

interface DateFormProps {
  shownDate: string;
  requestedDate: string;
  selected: string | undefined;
  kind: AccountKind | null;
  /** Today in Switzerland: the latest date balances can be asked for. */
  today: string;
  error: string | null;
}

/** The `?date=` picker and the `?kind=` filter; it keeps the selected Account. */
function DateForm({ shownDate, requestedDate, selected, kind, today, error }: DateFormProps) {
  return (
    <form aria-label="Balance date" className="flex flex-wrap items-center gap-2 text-sm">
      {selected && <input type="hidden" name="account" value={selected} />}
      <label className="flex items-center gap-2">
        <span className="text-muted">Balances on</span>
        <input type="date" name="date" defaultValue={shownDate} max={today} className={INPUT} />
      </label>
      <label className="flex items-center gap-2">
        <span className="text-muted">Kind</span>
        <select name="kind" defaultValue={kind ?? ''} className={INPUT}>
          <option value="">All kinds</option>
          {ACCOUNT_KINDS.map((option) => (
            <option key={option} value={option}>
              {ACCOUNT_KIND_LABELS[option]}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        className="rounded-md border border-rule-strong px-2 py-1 pointer-coarse:min-h-11"
      >
        Show
      </button>
      {requestedDate && (
        <Link
          href={accountsHref({ account: selected, kind: kind ?? undefined })}
          className="touch-target underline"
        >
          Today
        </Link>
      )}
      {error && <FieldError message={error} />}
    </form>
  );
}
