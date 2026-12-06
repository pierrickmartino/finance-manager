'use client';

import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { CARD_TILE_CLASS } from '@/components/surface';
import {
  RECENT_TRANSACTIONS,
  relativeDay,
  type Direction,
} from '@/lib/reporting/recent-transactions';
import { SectionTitle } from '../section-title';
import type { RecentTransactionRow } from './recent-transaction-row';

/**
 * Analytics' Recent transactions, drawn as Account balances' key is (`bank-strip.tsx`): a
 * row per Transaction, newest first (a tick in its direction's colour, its Payee's logo, its name
 * over its Category and how long ago it was booked, and its signed amount), each opening its
 * Transaction; and at the foot, under a `rule-strong` line, View all opening the Transactions.
 */

/**
 * How a row shows its direction: the word a screen reader says before its name, the colour of its
 * tick, and the colour of its signed amount. A Transfer side is neither income nor
 * expense, so it stays quiet: a `rule-strong` tick and its amount in plain ink.
 */
const DIRECTION_LOOK: Record<Direction, { label: string; tone: string; amount: string }> = {
  received: { label: 'Received', tone: 'bg-positive/70', amount: 'text-positive' },
  paid: { label: 'Paid', tone: 'bg-negative/70', amount: 'text-negative' },
  transfer: { label: 'Transfer', tone: 'bg-rule-strong', amount: 'text-ink' },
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
        className="mt-auto flex items-baseline justify-between gap-3 border-t border-rule-strong pt-2 font-semibold hover:underline pointer-coarse:py-3"
      >
        <span>View all</span>
        <span aria-hidden className="text-muted">
          →
        </span>
      </Link>
    </section>
  );
}

/**
 * One row, opening its Transaction: its direction (a tick, said as a word), its Payee's logo, its
 * name over its Category and how long ago it was booked, and its signed amount.
 */
function RecentTransactionLink({ transaction }: { transaction: RecentTransactionRow }) {
  const fmt = useFormatter();
  const look = DIRECTION_LOOK[transaction.direction];
  const sign = transaction.amountMinor > 0 ? '+' : '';
  const when = relativeDay(transaction.daysAgo) ?? fmt.date(transaction.bookingDate);
  return (
    <Link
      href={`/transactions/${transaction.id}`}
      className="flex items-center gap-2 rounded-md py-1 text-sm hover:bg-sunken"
    >
      <span aria-hidden className={`h-8 w-1 shrink-0 rounded-full ${look.tone}`} />
      <span className="sr-only">{`${look.label} `}</span>
      <Logo name={transaction.name} logoUrl={transaction.logoUrl} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{transaction.name}</span>
        <span className="truncate text-xs text-muted">{`${transaction.category} · ${when}`}</span>
      </span>
      <span className={`shrink-0 text-right whitespace-nowrap tabular-nums ${look.amount}`}>
        {`${sign}${fmt.amount(transaction.amountMinor, { currency: transaction.currency })}`}
      </span>
    </Link>
  );
}
