import { BASE_CURRENCY } from '@/lib/currency';
import Link from 'next/link';
import { Logo } from '@/components/logo';
import { BADGE_CLASS, CARD_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import { logoUrl } from '@/lib/website';
import type { AccountBalance } from '@/server/services/accounts/balances';
import type { AccountKind } from '@/lib/accounts/kinds';
import type { ValuedLifePolicy } from '@/server/services/pension';
import type { RealEstateValue } from '@/server/services/real-estate';
import { AccountListNav, AccountRowLink } from './accounts-pending';
import { LifePolicyLines, RealEstateLines } from './valued-lines';
import {
  accountsHref,
  groupByBank,
  isFoldedArchived,
  isOpenOn,
  ROW_QUIET_CLASS,
  rowClass,
  rowsWithoutRate,
  totalChfMinor,
} from './view';
import { NAV_FORWARD } from '@/components/nav-transition';

interface AccountListProps {
  balances: AccountBalance[];
  /** Each Real Estate, listed under the Accounts; none when the list is narrowed to a kind. */
  realEstate: readonly RealEstateValue[];
  /** Each Life policy, listed after them; none when the list is narrowed to a kind. */
  lifePolicies: readonly ValuedLifePolicy[];
  /** The selected Account's id; none while no Account is listed. */
  selected: string | undefined;
  /** The requested `?date=`, kept by every link. */
  date: string;
  /** The `?kind=` the list is narrowed to, kept by every link. */
  kind?: AccountKind;
  mismatchedAccounts: ReadonlySet<string>;
  /** Each Bank's website by its id, where its logo comes from (null with none). */
  bankWebsites: ReadonlyMap<string, string | null>;
  fmt: Formatter;
}

/** What every row and Bank heading of the list reads. */
interface ListContext {
  selected: string | undefined;
  date: string;
  kind?: AccountKind;
  mismatchedAccounts: ReadonlySet<string>;
  withoutRate: ReadonlySet<string>;
  bankWebsites: ReadonlyMap<string, string | null>;
  fmt: Formatter;
}

/**
 * The master list: Accounts grouped by Bank, each Bank with its logo and its CHF total, each
 * Account with its balance in its own Currency. Archived Accounts that hold nothing on the date are
 * folded away under "Archived" at the end, open while one of them is selected. Each Real Estate, then
 * each Life policy, follows the Accounts, as Net worth counts them too.
 */
export function AccountList({ balances, realEstate, lifePolicies, ...context }: AccountListProps) {
  const list: ListContext = {
    ...context,
    withoutRate: new Set(rowsWithoutRate(balances).map((row) => row.account.id)),
  };
  const shown = balances.filter((row) => !isFoldedArchived(row));
  const folded = balances.filter(isFoldedArchived);
  return (
    <AccountListNav className={`${CARD_CLASS} flex min-w-0 flex-col p-2`}>
      <BankGroups rows={shown} list={list} />
      <RealEstateLines realEstate={realEstate} date={context.date} fmt={context.fmt} />
      <LifePolicyLines lifePolicies={lifePolicies} fmt={context.fmt} />
      {folded.length > 0 && (
        <details
          open={folded.some((row) => row.account.id === context.selected)}
          className="mt-2 border-t border-rule pt-2"
        >
          <summary className="cursor-pointer px-2 py-1 text-sm text-muted pointer-coarse:py-3">
            Archived ({folded.length})
          </summary>
          <BankGroups rows={folded} list={list} />
        </details>
      )}
    </AccountListNav>
  );
}

function BankGroups({ rows, list }: { rows: AccountBalance[]; list: ListContext }) {
  return groupByBank(rows).map(({ bankName, rows: bankRows }) => (
    <section key={bankName} aria-label={bankName} className="flex flex-col">
      <BankHeading bankName={bankName} rows={bankRows} list={list} />
      <ul className="flex flex-col">
        {bankRows.map((row) => (
          <AccountRow key={row.account.id} row={row} list={list} />
        ))}
      </ul>
    </section>
  ));
}

function AccountRow({ row, list }: { row: AccountBalance; list: ListContext }) {
  const { account } = row;
  const isArchived = account.archivedAt !== null;
  const content = (
    <AccountRowContent
      row={row}
      hasMismatch={list.mismatchedAccounts.has(account.id)}
      hasNoRate={list.withoutRate.has(account.id)}
      fmt={list.fmt}
    />
  );
  return (
    <li>
      {/* From md up, the row selects the Account into the detail pane beside the list. */}
      <AccountRowLink
        href={accountsHref({ account: account.id, date: list.date, kind: list.kind })}
        accountId={account.id}
        isSelected={account.id === list.selected}
        isArchived={isArchived}
        className="hidden md:flex"
      >
        {content}
      </AccountRowLink>
      {/* On a phone the pane would open below the whole list: the row opens the Account. */}
      <Link
        transitionTypes={NAV_FORWARD}
        href={accountHref(account.id)}
        data-account-row=""
        className={`flex md:hidden ${rowClass(false, isArchived)}`}
      >
        {content}
      </Link>
    </li>
  );
}

/**
 * What an Account row shows: its name (whole in its tooltip when cut short) and marks, then its
 * balance (or that it is not open).
 */
function AccountRowContent({
  row,
  hasMismatch,
  hasNoRate,
  fmt,
}: {
  row: AccountBalance;
  hasMismatch: boolean;
  hasNoRate: boolean;
  fmt: Formatter;
}) {
  const { account } = row;
  return (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate" title={account.name}>
          {account.name}
        </span>
        {account.archivedAt && <span className="text-xs">(archived)</span>}
        {hasMismatch && <span className={`shrink-0 ${BADGE_CLASS.warning}`}>Mismatch</span>}
        {hasNoRate && <span className={`shrink-0 ${BADGE_CLASS.warning}`}>No FX rate</span>}
      </span>
      {isOpenOn(row) ? (
        <span className="shrink-0 whitespace-nowrap tabular-nums">
          {fmt.amount(row.balanceMinor, { currency: account.currency })}
        </span>
      ) : (
        <span className={`shrink-0 ${ROW_QUIET_CLASS}`}>Not open yet</span>
      )}
    </>
  );
}

/**
 * A Bank's logo and name (the heading, its name alone), then the CHF total of its Accounts that
 * could be summed, marked "(partial)" when one was left out for want of an FX rate (its row says
 * which). With none to sum it shows a dash, never CHF 0.00.
 */
function BankHeading({
  bankName,
  rows,
  list,
}: {
  bankName: string;
  rows: AccountBalance[];
  list: ListContext;
}) {
  const { amountMinor, missingRates, counted } = totalChfMinor(rows);
  const website = list.bankWebsites.get(rows[0]?.account.bankId ?? '') ?? null;
  return (
    <div className={`flex items-center justify-between gap-3 px-2 pt-3 pb-1 ${GROUP_LABEL_CLASS}`}>
      <span className="flex min-w-0 items-center gap-2">
        <Logo name={bankName} logoUrl={logoUrl(website)} size="sm" />
        <h2 className="truncate">{bankName}</h2>
      </span>
      {counted > 0 ? (
        <span className="shrink-0 whitespace-nowrap tabular-nums">
          {list.fmt.amount(amountMinor, { currency: BASE_CURRENCY })}
          {missingRates > 0 && ' (partial)'}
        </span>
      ) : (
        <span className="shrink-0">
          <span aria-hidden="true">—</span>
          <span className="sr-only">No {BASE_CURRENCY} total</span>
        </span>
      )}
    </div>
  );
}
