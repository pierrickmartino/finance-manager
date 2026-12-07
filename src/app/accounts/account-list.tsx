import { BASE_CURRENCY } from '@/server/services/fx/constants';
import Link from 'next/link';
import { CARD_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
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
              const { account, balanceMinor } = row;
              const isSelected = account.id === selected;
              return (
                <li key={account.id}>
                  <Link
                    href={accountsHref({ account: account.id, date, kind })}
                    scroll={false}
                    aria-current={isSelected ? 'true' : undefined}
                    className={`flex items-center justify-between gap-3 rounded-md px-2 py-2 text-sm ${
                      isSelected ? 'bg-sunken font-medium' : 'hover:bg-paper'
                    } ${account.archivedAt ? 'text-muted' : ''}`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {mismatchedAccounts.has(account.id) && (
                        <span
                          title="Snapshot mismatch"
                          className="h-2 w-2 shrink-0 rounded-full bg-warning"
                        >
                          <span className="sr-only">Snapshot mismatch</span>
                        </span>
                      )}
                      <span className="truncate">{account.name}</span>
                      {account.archivedAt && <span className="text-xs">(archived)</span>}
                    </span>
                    {isOpenOn(row) ? (
                      <span className="tabular-nums">
                        {fmt.amount(balanceMinor, { currency: account.currency })}
                      </span>
                    ) : (
                      <span className="shrink-0 text-muted">Not open yet</span>
                    )}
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
        className={`mt-3 rounded-md border border-dashed border-rule-strong px-2 py-2 text-center text-sm ${
          selected === NEW_ACCOUNT ? 'bg-sunken font-medium' : 'hover:bg-paper'
        }`}
      >
        + New Account
      </Link>
    </nav>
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
