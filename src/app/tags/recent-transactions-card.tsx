import Link from 'next/link';
import type { ReactElement } from 'react';
import { RecentRow } from '@/app/transactions/recent-row';
import { CARD_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { transactionCountLabel } from '@/lib/text';
import type { Tag } from '@/server/services/tags';
import type { TransactionListItem } from '@/server/services/transactions';

interface RecentTransactionsCardProps {
  tag: Tag;
  /** Its latest Transactions, newest first. */
  recent: TransactionListItem[];
  /** All of them, on the Transactions list. */
  transactionsHref: string;
  fmt: Formatter;
}

/** A Tag's latest Transactions and a link to all of them (of all time, whatever the Period). */
export function RecentTransactionsCard({
  tag: { name, transactionCount },
  recent,
  transactionsHref,
  fmt,
}: RecentTransactionsCardProps): ReactElement {
  return (
    <div className={`${CARD_CLASS} flex min-w-0 flex-col`}>
      <h3 className={`${GROUP_LABEL_CLASS} px-4 pt-3`}>Recent Transactions</h3>
      {recent.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted">
          No Transactions carry this Tag yet. Add it from a Transaction or with a Rule.
        </p>
      ) : (
        <ul aria-label={`Recent Transactions of ${name}`} className="divide-y divide-rule">
          {recent.map((transaction) => (
            <RecentRow key={transaction.id} transaction={transaction} fmt={fmt} />
          ))}
        </ul>
      )}
      {transactionCount > recent.length && (
        <Link
          href={transactionsHref}
          className="border-t border-rule px-4 py-3 text-sm font-medium text-ink-soft hover:bg-paper"
        >
          All {transactionCountLabel(transactionCount)} →
        </Link>
      )}
    </div>
  );
}
