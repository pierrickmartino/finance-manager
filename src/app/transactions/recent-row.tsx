import { TransactionAmount } from '@/components/transaction-amount';
import Link from 'next/link';
import { DATA_LINK_ROW_CLASS, DATA_ROW_LINK_CLASS } from '@/components/data-table';
import type { Formatter } from '@/lib/format';
import type { TransactionListItem } from '@/server/services/transactions';
import { TransactionSummary } from './transaction-summary';

/**
 * One of a detail pane's latest Transactions (the Payees, Categories and Tags pages), as the
 * Transactions list names it: its date, its Payee over its Category, bank text and Account, and
 * its amount, the whole row opening the Transaction.
 */
export function RecentRow({
  transaction,
  fmt,
}: {
  transaction: TransactionListItem;
  fmt: Formatter;
}) {
  return (
    <li className={`flex items-center gap-4 px-4 py-2 text-sm ${DATA_LINK_ROW_CLASS}`}>
      <span className="hidden w-20 shrink-0 text-muted tabular-nums sm:block">
        {fmt.date(transaction.bookingDate)}
      </span>
      <Link
        href={`/transactions/${transaction.id}`}
        className={`min-w-0 flex-1 ${DATA_ROW_LINK_CLASS}`}
      >
        <TransactionSummary transaction={transaction} fmt={fmt} hasDate />
      </Link>
      <span className="shrink-0 font-medium">
        <TransactionAmount
          minor={transaction.amountMinor}
          currency={transaction.currency}
          fmt={fmt}
        />
      </span>
    </li>
  );
}
