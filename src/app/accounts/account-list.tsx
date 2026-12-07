import { BASE_CURRENCY } from '@/server/services/fx/constants';
import Link from 'next/link';
import { BADGE_CLASS, CARD_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import type { AccountBalance } from '@/server/services/accounts/balances';
import type { AccountKind } from '@/server/services/accounts/input';
import { accountsHref, groupByBank, isOpenOn, NEW_ACCOUNT, totalChfMinor } from './view';

interface AccountListProps {
  balances: AccountBalance[];
  /** The selected Account's id, or `NEW_ACCOUNT`. */
  selected: string;
  /** The requested `?date=`, kept by every link. */
  date: string;
  /** The `?kind=` the list is narrowed to, kept by every link. */
  kind?: AccountKind;
  mismatchedAccounts: ReadonlySet<string>;
  fmt: Formatter;
}

/**
 * The master list: Accounts grouped by Bank, each Bank with its CHF total, each Account with
 * its balance in its own Currency. The last entry opens the New Account form.
 */
export function AccountList({
  balances,
  selected,
  date,
  kind,
  mismatchedAccounts,
  fmt,
}: AccountListProps) {
  return (
    <nav aria-label="Account list" className={`${CARD_CLASS} flex flex-col p-2`}>
      {groupByBank(balances).map(({ bankName, rows }) => (
        <section key={bankName} aria-label={bankName} className="flex flex-col">
          <BankHeading bankName={bankName} rows={rows} fmt={fmt} />
          <ul className="flex flex-col">
            {rows.map((row) => {
              const { account } = row;
              const content = (
                <AccountRowContent
                  row={row}
                  hasMismatch={mismatchedAccounts.has(account.id)}
                  fmt={fmt}
                />
              );
              return (
                <li key={account.id}>
                  {/* From md up, the row selects the Account into the detail pane beside the list. */}
                  <Link
                    href={accountsHref({ account: account.id, date, kind })}
                    scroll={false}
                    aria-current={account.id === selected ? 'true' : undefined}
                    className={`hidden md:flex ${rowClass(account.id === selected, account.archivedAt)}`}
                  >
                    {content}
                  </Link>
                  {/* On a phone the pane would open below the whole list: the row opens the Account. */}
                  <Link
                    href={accountHref(account.id)}
                    className={`flex md:hidden ${rowClass(false, account.archivedAt)}`}
                  >
                    {content}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <Link
        href={accountsHref({ account: NEW_ACCOUNT, date })}
        scroll={false}
        aria-current={selected === NEW_ACCOUNT ? 'true' : undefined}
        className={`mt-3 rounded-md border border-dashed border-rule-strong px-2 py-2 text-center text-sm pointer-coarse:py-3 ${
          selected === NEW_ACCOUNT ? 'bg-sunken font-medium' : 'hover:bg-paper'
        }`}
      >
        + New Account
      </Link>
    </nav>
  );
}

/**
 * An Account row's look. Rows stack, so on a touch screen each grows its own padding to 44px
 * (ADR-0034) rather than an overlapping hit area.
 */
function rowClass(isSelected: boolean, archivedAt: Date | null): string {
  const state = isSelected ? 'bg-sunken font-medium' : 'hover:bg-paper';
  return `items-center justify-between gap-3 rounded-md px-2 py-2 text-sm pointer-coarse:py-3 ${state} ${
    archivedAt ? 'text-muted' : ''
  }`;
}

/** What an Account row shows: its name and marks, then its balance (or that it is not open). */
function AccountRowContent({
  row,
  hasMismatch,
  fmt,
}: {
  row: AccountBalance;
  hasMismatch: boolean;
  fmt: Formatter;
}) {
  const { account } = row;
  return (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate">{account.name}</span>
        {account.archivedAt && <span className="text-xs">(archived)</span>}
        {hasMismatch && <span className={`shrink-0 ${BADGE_CLASS.warning}`}>Mismatch</span>}
      </span>
      {isOpenOn(row) ? (
        <span className="shrink-0 whitespace-nowrap tabular-nums">
          {fmt.amount(row.balanceMinor, { currency: account.currency })}
        </span>
      ) : (
        <span className="shrink-0 text-muted">Not open yet</span>
      )}
    </>
  );
}

/**
 * A Bank's name and the CHF total of its Accounts that could be summed. With none (no Account
 * open yet, or none with an FX rate) it shows a dash, never CHF 0.00; Accounts left out for want
 * of an FX rate are named under it.
 */
function BankHeading({
  bankName,
  rows,
  fmt,
}: {
  bankName: string;
  rows: AccountBalance[];
  fmt: Formatter;
}) {
  const { amountMinor, missingRates, counted } = totalChfMinor(rows);
  return (
    <>
      <h2 className={`flex justify-between gap-3 px-2 pt-3 pb-1 ${GROUP_LABEL_CLASS}`}>
        <span className="truncate">{bankName}</span>
        {counted > 0 ? (
          <span className="tabular-nums">
            {fmt.amount(amountMinor, { currency: BASE_CURRENCY })}
          </span>
        ) : (
          <span>
            <span aria-hidden="true">—</span>
            <span className="sr-only">No {BASE_CURRENCY} total</span>
          </span>
        )}
      </h2>
      {missingRates > 0 && (
        <p className="px-2 pb-1 text-right text-xs text-muted">
          {missingRates} without an FX rate, left out
        </p>
      )}
    </>
  );
}
