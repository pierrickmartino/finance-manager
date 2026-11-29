'use client';

import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import { BADGE_CLASS, INSIGHT_TILE_CLASS, TILE_CLASS } from '@/components/surface';
import { readCard, type CardFlow, type MonthFlow, type WidgetCardData } from '@/lib/reporting/card';
import { plural } from '@/lib/reporting/drill-summary';
import type { TimeAxis } from '@/server/services/reporting/query';
import { barLabel, spendingBars, spendingInsight } from '@/lib/reporting/overview';
import {
  RECENT_TRANSACTIONS,
  relativeDay,
  type Direction,
} from '@/lib/reporting/recent-transactions';
import { FigureLink } from './figure-link';
import type { RecentTransactionRow } from './recent-transaction-row';

type Money = (minor: number) => string;

/** The income and expense of the first card whose Widget holds both (the cards' own reading). */
function overviewFlow(cards: WidgetCardData[], money: Money): CardFlow | null {
  for (const card of cards) {
    const { flow } = readCard(card, money);
    if (flow) return flow;
  }
  return null;
}

/** What a card's figures leave out for want of an FX rate, when anything: as a Widget's card says. */
function Unconverted({ count, of, className }: { count: number; of: string; className: string }) {
  if (count <= 0) return null;
  return <p className={`text-sm ${className}`}>{plural(count, of)} left out: no FX rate yet.</p>;
}

interface SpendingChartProps {
  months: MonthFlow[];
  /** The period of the Widget's rows, which the caption names. */
  period: TimeAxis;
  money: Money;
}

/**
 * Each full period's spending as a bar against the dashed average line, the latest lit. It fills
 * the card's height from `lg` up; below, the card has no set height, so the bars get one.
 */
function SpendingChart({ months, period, money }: SpendingChartProps) {
  const chart = spendingBars(months);
  if (!chart) return null;
  const { bars, average, averageShare } = chart;
  const caption = `Spent per ${period}`;
  const label = `${caption}: ${bars.map((bar) => `${bar.label} ${money(bar.expense)}`).join(', ')}. Average ${money(Math.round(average))}.`;
  return (
    <figure className="mt-6 flex min-h-40 flex-1 flex-col">
      <figcaption className="flex items-baseline justify-between text-xs text-on-ramp/70">
        <span>{caption}</span>
        <span>
          Average <span className="tabular-nums">{money(Math.round(average))}</span>
        </span>
      </figcaption>
      <div
        role="img"
        aria-label={label}
        className="relative mt-2 flex h-32 items-end gap-1.5 lg:h-auto lg:flex-1"
      >
        <div
          aria-hidden
          className="absolute inset-x-0 border-t border-dashed border-on-ramp/50"
          style={{ bottom: `${averageShare * 100}%` }}
        />
        {bars.map((bar) => (
          <div
            key={bar.label}
            title={`${bar.label}: ${money(bar.expense)}`}
            className={`flex-1 rounded-t-md ${bar.isLatest ? 'bg-on-ramp' : 'bg-on-ramp/25'}`}
            style={{ height: `${Math.max(2, bar.share * 100)}%` }}
          />
        ))}
      </div>
      {/* Contained, so many labels (a day's each) truncate rather than widen the card. */}
      <div
        aria-hidden
        className="mt-1.5 flex gap-1.5 text-[10px] text-on-ramp/60 contain-inline-size"
      >
        {bars.map((bar) => (
          <span
            key={bar.label}
            className={`flex-1 truncate text-center ${bar.isLatest ? 'font-medium text-on-ramp' : ''}`}
          >
            {barLabel(bar.label, period)}
          </span>
        ))}
      </div>
    </figure>
  );
}

/**
 * How the latest full month compares, on a deep step of the ramp: one sentence, then each full month's
 * spending against the average. As tall as Recent transactions (both span the overview row's two
 * rows from `lg` up).
 */
export function InsightCard({
  cards,
  unconvertedCount = 0,
}: {
  cards: WidgetCardData[];
  /** Transactions left out of its figures for want of an FX rate. */
  unconvertedCount?: number;
}) {
  const fmt = useFormatter();
  const money: Money = (minor) => fmt.amount(minor, { currency: 'CHF', isWhole: true });
  const flow = overviewFlow(cards, (minor) => fmt.amount(minor, { currency: 'CHF' }));
  const insight = flow ? spendingInsight(flow.months, flow.period) : null;
  if (!flow || !insight) return null;
  const [before, change, after] = insight.detail;
  return (
    <section
      aria-labelledby="overview-insight"
      className={`${INSIGHT_TILE_CLASS} flex flex-col lg:row-span-2 lg:self-stretch`}
    >
      <h2 id="overview-insight" className="font-display text-lg leading-snug tracking-tight">
        {insight.headline}
      </h2>
      <p className="mt-3 max-w-sm text-on-ramp/80">
        {before}
        <FigureLink
          href={flow.changeHref}
          className={flow.changeHref ? 'underline underline-offset-4' : ''}
        >
          {change}
        </FigureLink>
        {after}
      </p>
      <Unconverted count={unconvertedCount} of="Transaction" className="mt-2 text-on-ramp/80" />
      <SpendingChart months={flow.months} period={flow.period} money={money} />
      {flow.latestHref && (
        <Link
          href={flow.latestHref}
          className="mt-6 self-start rounded-lg bg-on-ramp px-5 py-2.5 text-sm font-medium text-paper shadow-lg hover:bg-on-ramp/90"
        >
          See the Transactions
        </Link>
      )}
    </section>
  );
}

interface RecentTransactionsCardProps {
  /** The rows, newest first. */
  recent: RecentTransactionRow[];
}

/**
 * Recent transactions: the latest Transactions, newest first, each a row with its name, Category,
 * how long ago it was booked and its signed amount, opening its page. The same card on Analytics
 * and the Dashboard Story.
 */
export function RecentTransactionsCard({ recent }: RecentTransactionsCardProps) {
  return (
    <section aria-labelledby="overview-recent" className={`${TILE_CLASS} lg:row-span-2`}>
      <div className="flex items-center justify-between">
        <h2 id="overview-recent" className="font-medium">
          {RECENT_TRANSACTIONS}
        </h2>
        <Link href="/transactions" className="text-sm text-muted hover:text-ink">
          View all
        </Link>
      </div>
      <RecentTransactionsList recent={recent} />
    </section>
  );
}

/**
 * How a row of Recent transactions shows its direction: a glyph (hidden from assistive tech), the
 * word a screen reader says instead, and the colour of the glyph and the signed amount. A Transfer
 * side is neither income nor expense, so it stays in plain ink.
 */
const DIRECTION_LOOK: Record<Direction, { glyph: string; label: string; color: string }> = {
  received: { glyph: '↓', label: 'Received', color: 'text-positive' },
  paid: { glyph: '↑', label: 'Paid', color: 'text-negative' },
  transfer: { glyph: '⇄', label: 'Transfer', color: 'text-ink' },
};

interface RecentTransactionsListProps {
  recent: RecentTransactionRow[];
}

/** The body of Recent transactions: a row per Transaction, or a line saying there are none yet. */
function RecentTransactionsList({ recent }: RecentTransactionsListProps) {
  if (recent.length === 0) return <p className="mt-3 text-sm text-muted">No Transactions yet.</p>;
  return (
    <ol aria-label="Recent Transactions, newest first" className="mt-3 flex flex-col gap-1">
      {recent.map((transaction) => (
        <li key={transaction.id}>
          <RecentTransactionLink transaction={transaction} />
        </li>
      ))}
    </ol>
  );
}

interface RecentTransactionLinkProps {
  transaction: RecentTransactionRow;
}

/**
 * One row of Recent transactions, opening its Transaction: its direction (a glyph, said as a word),
 * name and signed amount, then its Category badge and how long ago it was booked.
 */
function RecentTransactionLink({ transaction }: RecentTransactionLinkProps) {
  const fmt = useFormatter();
  const look = DIRECTION_LOOK[transaction.direction];
  const sign = transaction.amountMinor > 0 ? '+' : '';
  return (
    <Link
      href={`/transactions/${transaction.id}`}
      className="-mx-2 block rounded-lg px-2 py-1.5 hover:bg-sunken"
    >
      <span className="flex items-baseline gap-3">
        <span aria-hidden="true" className={`w-4 shrink-0 text-center text-sm ${look.color}`}>
          {look.glyph}
        </span>
        <span className="sr-only">{`${look.label} `}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{transaction.name}</span>
        <span className={`text-sm whitespace-nowrap tabular-nums ${look.color}`}>
          {`${sign}${fmt.amount(transaction.amountMinor, { currency: transaction.currency })}`}
        </span>
      </span>
      {/* Indented past the glyph (w-4 + gap-3), so the badge lines up under the name. */}
      <span className="mt-1 flex min-w-0 items-center gap-2 pl-7 text-xs text-muted">
        <span className={`${BADGE_CLASS.neutral} truncate`}>{transaction.category}</span>
        <span className="whitespace-nowrap">
          {relativeDay(transaction.daysAgo) ?? fmt.date(transaction.bookingDate)}
        </span>
      </span>
    </Link>
  );
}
