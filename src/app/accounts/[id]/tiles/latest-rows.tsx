import { TransactionAmount } from '@/components/transaction-amount';
import type { Formatter } from '@/lib/format';
import type { Ledger, LedgerMovementRow } from '@/server/services/accounts/ledger';
import { classificationKindClass } from '../../../transactions/transaction-display';
import { classificationText } from '../ledger-display';

const LATEST_ROWS = 6;

const isMovement = (row: Ledger['rows'][number]): row is LedgerMovementRow =>
  row.kind === 'transaction' || row.kind === 'snapshot';

/** The Ledger's latest rows, newest first, as its tile shows them: plain text under its link. */
export function LatestRows({ ledger, fmt }: { ledger: Ledger; fmt: Formatter }) {
  const isSnapshots = ledger.mode === 'snapshots';
  const items = isSnapshots ? 'Balance snapshots' : 'Transactions';
  const rows = ledger.rows.filter(isMovement);
  if (rows.length === 0) {
    return <p className="text-sm text-muted">No {items} in this Period.</p>;
  }
  const { currency } = ledger.account;
  return (
    <>
      <p className="mb-1 text-xs text-muted">
        {rows.length > LATEST_ROWS ? `Latest ${LATEST_ROWS} of ${rows.length}` : rows.length}{' '}
        {rows.length === 1 ? items.slice(0, -1) : items}
      </p>
      <ul className="divide-y divide-rule text-sm">
        {rows
          .slice(-LATEST_ROWS)
          .toReversed()
          .map((row, index) => (
            <li key={index} className="flex items-baseline gap-4 py-2">
              <span className="shrink-0 text-muted tabular-nums">{fmt.date(row.date)}</span>
              <span className="min-w-0 flex-1 truncate font-medium">
                {row.kind === 'transaction' ? row.name || '(no description)' : 'Balance snapshot'}
              </span>
              {row.kind === 'transaction' && (
                <span
                  className={`hidden min-w-0 truncate md:block ${classificationKindClass(row.classification.kind)}`}
                >
                  {classificationText(row.classification)}
                </span>
              )}
              <span className="shrink-0 text-right font-medium tabular-nums md:w-28">
                {row.kind === 'transaction' ? (
                  <TransactionAmount
                    minor={row.amountMinor}
                    currency={currency}
                    fmt={fmt}
                    hasCurrencyCode={false}
                  />
                ) : (
                  fmt.amount(row.balanceAfterMinor, { currency, hasCurrencyCode: false })
                )}
              </span>
            </li>
          ))}
      </ul>
    </>
  );
}
