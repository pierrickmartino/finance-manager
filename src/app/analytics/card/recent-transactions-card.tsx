'use client';

import { Icon } from '@/components/app-shell/icon';
import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { CARD_TILE_CLASS, ROW_LINK_CLASS } from '@/components/surface';
import {
  RECENT_TRANSACTIONS,
  relativeDay,
  type Direction,
} from '@/lib/reporting/recent-transactions';
import { SectionTitle } from '../section-title';
import { amountClass, classificationKindClass } from '@/app/transactions/transaction-display';
import type { RecentTransactionRow } from './recent-transaction-row';

/**
 * Analytics' Recent transactions, drawn as Account balances' key is (`bank-strip.tsx`): a
 * row per Transaction, newest first (its Payee's logo, its name over its Category and when it was
 * booked, and its signed amount), each opening its Transaction; and at the foot, under a
 * `rule-strong` line, View all opening the Transactions. It colours as the Transactions list does
 * (ADR-0036): money in stands out in `positive`, money out stays in ink, as most rows are, and a
 * Transfer's and Unclassified's Category words stand out (`info`, `warning`).
 */

/** The word a screen reader says before a row's name: which way its money moved. */
const DIRECTION_LABEL: Record<Direction, string> = {
  received: 'Received',
  paid: 'Paid',
  transfer: 'Transfer',
};

interface RecentTransactionsCardProps {
  /** The rows, newest first. */
  recent: RecentTransactionRow[];
}

export function RecentTransactionsCard({ recent }: RecentTransactionsCardProps) {
  return (
    <section
      aria-labelledby="overview-recent"
      className={`${CARD_TILE_CLASS} flex min-w-0 flex-col gap-4`}
    >
      <SectionTitle level="h2" id="overview-recent">
        {RECENT_TRANSACTIONS}
      </SectionTitle>
      {recent.length === 0 ? (
        <p className="text-sm text-muted">No Transactions yet.</p>
      ) : (
        <ol aria-label="Recent transactions, newest first" className="flex flex-col">
          {recent.map((transaction) => (
            <li key={transaction.id}>
              <RecentTransactionLink transaction={transaction} />
            </li>
          ))}
        </ol>
      )}
      <Link
        href="/transactions"
        className={`mt-auto flex items-center justify-between gap-3 border-t border-rule-strong pt-2 font-semibold pointer-coarse:py-3 ${ROW_LINK_CLASS}`}
      >
        <span>View all</span>
        <Icon name="arrowRight" className="size-4 shrink-0 text-muted" />
      </Link>
    </section>
  );
}

/**
 * One row, opening its Transaction: its direction (said as a word; seen in its amount's sign), its
 * Payee's logo, its name over its Category and when it was booked, and its signed amount.
 */
function RecentTransactionLink({ transaction }: { transaction: RecentTransactionRow }) {
  const fmt = useFormatter();
  const { amountMinor, currency } = transaction;
  // The code, then the number with its sign (ADR-0044): a receipt's plus stands where a minus would.
  const amount =
    amountMinor > 0
      ? `${currency} +${fmt.amount(amountMinor, { currency, hasCurrencyCode: false })}`
      : fmt.amount(amountMinor, { currency });
  const when = relativeDay(transaction.daysAgo) ?? fmt.date(transaction.bookingDate);
  return (
    <Link
      href={`/transactions/${transaction.id}`}
      className="flex items-center gap-2 rounded-md py-1 text-sm hover:bg-sunken"
    >
      <span className="sr-only">{`${DIRECTION_LABEL[transaction.direction]} `}</span>
      <Logo name={transaction.name} logoUrl={transaction.logoUrl} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{transaction.name}</span>
        <span className="truncate text-xs text-muted">
          <span className={classificationKindClass(transaction.kind)}>{transaction.category}</span>
          {` · ${when}`}
        </span>
      </span>
      <span
        className={`shrink-0 text-right whitespace-nowrap tabular-nums ${amountClass(amountMinor)}`}
      >
        {amount}
      </span>
    </Link>
  );
}
