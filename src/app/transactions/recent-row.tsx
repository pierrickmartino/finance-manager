import { ROW_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import type { Formatter } from '@/lib/format';
import type { TransactionListItem } from '@/server/services/transactions';
import { categoryText } from './transaction-display';

/**
 * One of a detail pane's latest Transactions (the Payees, Categories and Tags pages): its date, its
 * description over its Account and Category, and its amount, opening the Transaction.
 */
export function RecentRow({
  transaction,
  fmt,
}: {
  transaction: TransactionListItem;
  fmt: Formatter;
}) {
  const classification = categoryText(transaction);
  return (
    <li className="flex items-center gap-4 px-4 py-2.5 text-sm">
      <span className="w-24 shrink-0 text-muted tabular-nums">
        {fmt.date(transaction.bookingDate)}
      </span>
      <Link
        href={`/transactions/${transaction.id}`}
        className={`min-w-0 flex-1 truncate ${ROW_LINK_CLASS}`}
      >
        {transaction.rawDescription || '(no description)'}
        <span className="block truncate text-xs text-muted">
          {transaction.accountName} · {classification}
        </span>
      </Link>
      <span
        className={`shrink-0 tabular-nums ${transaction.amountMinor > 0 ? 'text-positive' : ''}`}
      >
        {fmt.amount(transaction.amountMinor, { currency: transaction.currency })}
      </span>
    </li>
  );
}
