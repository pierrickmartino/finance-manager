import { MissingPrerequisite } from '@/components/missing-prerequisite';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { KEY_FIGURE_AMOUNT_CLASS, PAGE_TITLE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';
import { addHref } from '@/lib/add-param';
import type { Formatter } from '@/lib/format';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { listAccountBalances, type AccountBalance } from '@/server/services/accounts/balances';
import { ACCOUNT_KIND_LABELS, type AccountKind } from '@/lib/accounts/kinds';
import { listSnapshotMismatches } from '@/server/services/balance-snapshots';
import { listBanks, type Bank } from '@/server/services/banks';
import {
  listHolders,
  listLifePolicies,
  type Holder,
  type ValuedLifePolicy,
} from '@/server/services/pension';
import { listRealEstate, type RealEstateValue } from '@/server/services/real-estate';
import {
  getNetWorthIncludingPension,
  type NetWorthIncludingPension,
} from '@/server/services/reporting/net-worth-including-pension';
import type { ServiceContext } from '@/server/services/context';
import { ServiceError } from '@/server/services/errors';
import { getRateStatus } from '@/server/services/fx';
import { swissToday } from '@/server/services/fx/dates';
import { BackTo } from '@/app/drill/drill-table';
import { backLink, originFromParams } from '@/lib/reporting/drill-origin';
import { AccountDetail, type EarlierBalance } from './account-detail';
import { CreateAccountForm } from './account-form';
import {
  AccountsPendingProvider,
  AccountsPendingRegion,
  BalanceFilters,
  RememberSelection,
} from './accounts-pending';
import { AccountList } from './account-list';
import { PensionLine } from './pension-line';
import { RateStatusLine, RateStatusNotice } from './rate-status';
import { SnapshotMismatches } from './snapshot-mismatches';
import {
  accountKindOf,
  balanceDates,
  filterByKind,
  invalidDateMessage,
  isFutureDate,
  accountsHref,
  rowsWithoutRate,
  SELECTED_ACCOUNT_COOKIE,
  selectAccount,
  totalChfMinor,
  NET_WORTH,
  netWorthNote,
  totalLabel,
} from './view';
import { NavTransition } from '@/components/nav-transition';
import { PrototypeSwitcher } from '@/components/prototype-switcher';
import { Variant, VARIANTS, variantOf } from './prototype';
import { loadPrototype } from './prototype/load';

export const metadata: Metadata = { title: 'Accounts · Finance Manager' };

interface AccountsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const param = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : undefined;

/** What the page sums into Net worth on a date. */
interface NetWorthLines {
  /** Every Account, as `listAccountBalances` lists them: the page narrows its list itself. */
  accounts: AccountBalance[];
  /** Each Real Estate (by name) with its value on the date; none when narrowed to a kind. */
  realEstate: RealEstateValue[];
  /** Each Life policy (by name) with its value on the date; none when narrowed to a kind. */
  lifePolicies: ValuedLifePolicy[];
}

/**
 * The page's lines on `date`: every Account's balance and, listed under them, each Real Estate's
 * and Life policy's value, all counted in Net worth (ADR-0045, ADR-0048). Narrowed to one Account
 * `kind`, the total is only that kind's, so Real Estate and Life policies are left out.
 */
async function listNetWorthLines(
  ctx: ServiceContext,
  date: string,
  kind: AccountKind | null,
): Promise<NetWorthLines> {
  const [accounts, realEstate, lifePolicies] = await Promise.all([
    listAccountBalances(ctx, { date }),
    kind ? [] : listRealEstate(ctx, { date }),
    kind ? [] : listLifePolicies(ctx, { date }),
  ]);
  return { accounts, realEstate, lifePolicies };
}

interface LoadedBalances extends NetWorthLines {
  /** The day the lines stand at. */
  date: string;
  error: string | null;
}

/** Net worth's lines on the requested date; on an invalid date, today's, with the error to show. */
async function loadBalances(
  ctx: ServiceContext,
  requestedDate: string,
  kind: AccountKind | null,
): Promise<LoadedBalances> {
  const today = swissToday();
  const date = requestedDate || today;
  try {
    return { ...(await listNetWorthLines(ctx, date, kind)), date, error: null };
  } catch (error: unknown) {
    if (!(error instanceof ServiceError)) throw error;
    return { ...(await listNetWorthLines(ctx, today, kind)), date: today, error: error.message };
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
 * the selected one (`?account=`, else the one last selected, else the first) on the right.
 * Balances are on `?date=`, today by default; `?kind=` narrows the list to one account kind. An
 * Account is added from the Add button, in the Add drawer (`?add=account`, ADR-0046). With no
 * Account yet the page says so, beside the Real Estate and Life policies Net worth counts, or alone
 * when there is none.
 */
export default async function AccountsPage({ searchParams }: AccountsPageProps) {
  const ctx = await getServiceContext();
  const params = await searchParams;
  const requestedDate = param(params.date) ?? '';
  const kind = accountKindOf(param(params.kind));
  const today = swissToday();
  // Nothing is booked after today yet: a future date would show today's balances under its name.
  const isFuture = isFutureDate(requestedDate, today);
  const [
    { accounts: allBalances, realEstate, lifePolicies, date: shownDate, error },
    rateStatus,
    banks,
    holders,
    mismatches,
    includingPension,
    fmt,
    cookieStore,
  ] = await Promise.all([
    loadBalances(ctx, isFuture ? '' : requestedDate, kind),
    getRateStatus(ctx),
    listBanks(ctx),
    listHolders(ctx),
    listSnapshotMismatches(ctx),
    kind ? null : getNetWorthIncludingPension(ctx, { date: today }),
    getFormatter(),
    cookies(),
  ]);
  const hasAccounts = allBalances.length > 0;
  if (!hasAccounts && realEstate.length + lifePolicies.length === 0) {
    return (
      <FirstAccount
        banks={banks}
        holders={holders}
        kind={kind}
        includingPension={includingPension}
        fmt={fmt}
      />
    );
  }

  // Not an error: the date was read as today, and the page says so.
  const dateNotice = isFuture
    ? `${fmt.date(requestedDate)} is still to come, so these are today's balances.`
    : error && invalidDateMessage(requestedDate);
  const balances = filterByKind(allBalances, kind);
  // None are listed when the page is narrowed to a kind.
  const hasLines = balances.length + realEstate.length + lifePolicies.length > 0;
  const remembered = cookieStore.get(SELECTED_ACCOUNT_COOKIE)?.value;
  const selection = selectAccount(balances, param(params.account), remembered);
  const selected = selection?.account.id;
  const earlier = selected ? await loadEarlier(ctx, selected, shownDate) : [];
  const listParams = { date: requestedDate, kind: kind ?? undefined };

  // PROTOTYPE: throwaway, see ./prototype/README.md. Never in a production build.
  const variant = variantOf(param(params.variant));
  if (variant) {
    const data = await loadPrototype(ctx, {
      balances,
      banks,
      mismatched: new Set(mismatches.map((check) => check.accountId)),
      date: shownDate,
      kind,
    });
    return (
      <AccountsPendingProvider>
        <section className="flex flex-col gap-6 pb-16">
          <TitleRow aside={<AddAccountButton />}>
            <h1 className={PAGE_TITLE_CLASS}>Accounts</h1>
          </TitleRow>
          <Variant variant={variant} data={data} />
          <AddAccountDrawer banks={banks} holders={holders} kind={kind} />
        </section>
        <PrototypeSwitcher variants={VARIANTS} current={variant} />
      </AccountsPendingProvider>
    );
  }

  return (
    <NavTransition>
      <AccountsPendingProvider>
        <section className="flex flex-col gap-6">
          {/* Opened from a figure of Analytics: the way back to it, as a Drill-down has. */}
          {params.origin === 'analytics' && (
            <div className="-mb-3">
              <BackTo {...backLink(originFromParams(params))} />
            </div>
          )}
          <TitleRow aside={<AddAccountButton />}>
            <h1 className={PAGE_TITLE_CLASS}>Accounts</h1>
          </TitleRow>
          <header className="-mt-3 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              {hasLines && (
                <AccountsPendingRegion part="list">
                  <Total
                    balances={balances}
                    realEstate={realEstate}
                    lifePolicies={lifePolicies}
                    label={totalLabel(kind)}
                    date={shownDate}
                    isToday={shownDate === today}
                    links={listParams}
                    fmt={fmt}
                  />
                </AccountsPendingRegion>
              )}
              {!kind && (
                <PensionLine figure={includingPension} isToday={shownDate === today} fmt={fmt} />
              )}
              {hasAccounts && <RateStatusLine status={rateStatus} fmt={fmt} />}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <BalanceFilters
                // Remounted with each page, so its fields show the page's date and kind.
                key={`${shownDate}|${kind ?? ''}`}
                shownDate={shownDate}
                requestedDate={requestedDate}
                // Only what the URL asked for: the Account selected by default stays out of it.
                selected={param(params.account)}
                kind={kind}
                today={today}
              />
            </div>
          </header>

          {dateNotice && (
            <p role="status" className="-mt-3 text-sm text-muted">
              {dateNotice}
            </p>
          )}

          {/* Real Estate and Life policies are in CHF: with no Account, no FX rate is needed. */}
          {hasAccounts && <RateStatusNotice status={rateStatus} fmt={fmt} />}

          <SnapshotMismatches
            mismatches={mismatches}
            accounts={allBalances.map((balance) => balance.account)}
          />

          {/* One column on a phone that never grows past the screen (minmax(0, 1fr)), so a long name
            truncates instead of pushing the balances out of view. */}
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 md:grid-cols-[18rem_minmax(0,1fr)] lg:grid-cols-[22rem_minmax(0,1fr)]">
            {hasLines ? (
              <AccountsPendingRegion part="list" className="min-w-0">
                <AccountList
                  balances={balances}
                  realEstate={realEstate}
                  lifePolicies={lifePolicies}
                  selected={selected}
                  date={requestedDate}
                  kind={kind ?? undefined}
                  mismatchedAccounts={new Set(mismatches.map((check) => check.accountId))}
                  bankWebsites={new Map(banks.map((bank) => [bank.id, bank.website]))}
                  fmt={fmt}
                />
              </AccountsPendingRegion>
            ) : (
              <p className="text-sm text-muted">
                No {kind ? ACCOUNT_KIND_LABELS[kind] : ''} Accounts.{' '}
                <Link href={accountsHref({ date: requestedDate })} className="underline">
                  Show every kind
                </Link>
              </p>
            )}
            {!hasAccounts && <NoAccountYet />}
            {selection && (
              // On a phone the list's rows open the Account itself, so the pane is left out there.
              <AccountsPendingRegion part="detail" className="hidden min-w-0 md:block">
                <RememberSelection accountId={selection.account.id} />
                <AccountDetail
                  key={selection.account.id}
                  balance={selection}
                  earlier={earlier}
                  mismatches={mismatches.filter((check) => check.accountId === selected)}
                  today={today}
                  fmt={fmt}
                />
              </AccountsPendingRegion>
            )}
          </div>
          <AddAccountDrawer banks={banks} holders={holders} kind={kind} />
          {process.env.NODE_ENV !== 'production' && (
            <PrototypeSwitcher variants={VARIANTS} current="" />
          )}
        </section>
      </AccountsPendingProvider>
    </NavTransition>
  );
}

function AddAccountButton() {
  return <AddButton choices={[{ kind: 'account', item: 'Account' }]} />;
}

interface AddAccountDrawerProps {
  banks: Bank[];
  /** Whom a 3a Account can belong to. */
  holders: Holder[];
  /** The kind the list is narrowed to: the new Account's kind to start with. */
  kind: AccountKind | null;
}

/**
 * The Add drawer creating an Account (`?add=account`): its form, or, with no Bank yet, what is
 * missing and the way to add it.
 */
function AddAccountDrawer({ banks, holders, kind }: AddAccountDrawerProps) {
  return (
    <AddDrawer
      kind="account"
      title="Add Account"
      description="Where money is held at a Bank, with the balance it starts from."
    >
      {banks.length > 0 ? (
        <CreateAccountForm banks={banks} holders={holders} defaultKind={kind ?? undefined} />
      ) : (
        <MissingPrerequisite
          href={addHref('/banks', '', 'bank')}
          action="Add a Bank"
          after="first, then add its Accounts here."
        >
          An Account is held at a Bank, and there is none yet.
        </MissingPrerequisite>
      )}
    </AddDrawer>
  );
}

interface FirstAccountProps extends AddAccountDrawerProps {
  includingPension: NetWorthIncludingPension | null;
  fmt: Formatter;
}

/** Said beside the Add button until the first Account is added. */
function NoAccountYet() {
  return (
    <p className="text-sm text-muted">
      No Accounts yet. An Account holds a balance at a Bank: add one to follow it here.
    </p>
  );
}

/**
 * The page with nothing Net worth counts: no filters, total or FX notices over nothing, only the
 * Add button and a line saying there is no Account yet.
 */
function FirstAccount({ banks, holders, kind, includingPension, fmt }: FirstAccountProps) {
  return (
    <AccountsPendingProvider>
      <section className="flex flex-col gap-6">
        <TitleRow aside={<AddAccountButton />}>
          <h1 className={PAGE_TITLE_CLASS}>Accounts</h1>
        </TitleRow>
        <NoAccountYet />
        {kind && (
          <Link href={accountsHref({})} className="self-start text-sm text-muted underline">
            Show every kind
          </Link>
        )}
        {!kind && <PensionLine figure={includingPension} isToday fmt={fmt} />}
        <AddAccountDrawer banks={banks} holders={holders} kind={kind} />
      </section>
    </AccountsPendingProvider>
  );
}

const TOTAL_LABEL_ID = 'accounts-total-label';

interface TotalProps {
  balances: AccountBalance[];
  /** Each Real Estate counted in Net worth; none for a kind's total. */
  realEstate: readonly RealEstateValue[];
  /** Each Life policy counted in Net worth; none for a kind's total. */
  lifePolicies: readonly ValuedLifePolicy[];
  /** "Net worth", or the total of the kind the list is narrowed to. */
  label: string;
  date: string;
  isToday: boolean;
  /** The date and kind the links to the left-out Accounts keep. */
  links: { date: string; kind?: AccountKind };
  fmt: Formatter;
}

/**
 * The page's figure, drawn as Analytics' Key figures are: its name and when it stands, then the CHF
 * total of the Accounts open on the date and, over every kind, of each Real Estate and Life policy. A balance is stated, not judged: the figure stays `ink`
 * below zero too (a mortgage makes Net worth negative by design). The Accounts it leaves out for
 * want of an FX rate are named, each linked to its row. With nothing to sum it shows a dash and
 * says why, never CHF 0.00.
 */
function Total({
  balances,
  realEstate,
  lifePolicies,
  label,
  date,
  isToday,
  links,
  fmt,
}: TotalProps) {
  const { amountMinor, counted } = totalChfMinor(balances, [...realEstate, ...lifePolicies]);
  const leftOut = rowsWithoutRate(balances);
  const isNetWorth = label === NET_WORTH;
  return (
    <div role="group" aria-labelledby={TOTAL_LABEL_ID} className="flex flex-col gap-0.5">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span id={TOTAL_LABEL_ID} className="text-ink-soft">
          {label}
        </span>
        <span className="text-muted">{isToday ? 'Today' : `On ${fmt.date(date)}`}</span>
      </p>
      {counted > 0 ? (
        <p className={KEY_FIGURE_AMOUNT_CLASS}>
          {fmt.amount(amountMinor, { currency: BASE_CURRENCY })}
          {leftOut.length > 0 && <span className="text-base text-muted"> (partial)</span>}
        </p>
      ) : (
        <p className={`${KEY_FIGURE_AMOUNT_CLASS} text-muted`}>
          <span aria-hidden="true">—</span>
          <span className="sr-only">No total</span>
        </p>
      )}
      {isNetWorth && counted > 0 && (
        <p className="text-xs text-muted">{netWorthNote(realEstate, lifePolicies)}</p>
      )}
      {leftOut.length > 0 ? (
        <p className="text-sm text-warning">
          Left out, no FX rate:{' '}
          {leftOut.map((row, index) => (
            <span key={row.account.id}>
              {index > 0 && ', '}
              <Link
                href={accountsHref({ account: row.account.id, ...links })}
                scroll={false}
                className="underline"
              >
                {row.account.name}
              </Link>
            </span>
          ))}
        </p>
      ) : (
        counted === 0 && <p className="text-sm text-muted">No Account was open yet</p>
      )}
    </div>
  );
}
