'use client';

import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import { INSIGHT_TILE_CLASS } from '@/components/surface';
import { readCard, type CardFlow, type MonthFlow, type CardData } from '@/lib/reporting/card';
import { plural } from '@/lib/reporting/drill-summary';
import type { TimeAxis } from '@/server/services/reporting/query';
import { barLabel, spendingBars, spendingInsight } from '@/lib/reporting/overview';
import { FigureLink } from './figure-link';

type Money = (minor: number) => string;

/** The income and expense of the first card whose Card holds both (the cards' own reading). */
function overviewFlow(cards: CardData[], money: Money): CardFlow | null {
  for (const card of cards) {
    const { flow } = readCard(card, money);
    if (flow) return flow;
  }
  return null;
}

/** What a card's figures leave out for want of an FX rate, when anything: as a Card says. */
function Unconverted({ count, of, className }: { count: number; of: string; className: string }) {
  if (count <= 0) return null;
  return <p className={`text-sm ${className}`}>{plural(count, of)} left out: no FX rate yet.</p>;
}

interface SpendingChartProps {
  months: MonthFlow[];
  /** The period of the Card's rows, which the caption names. */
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
  cards: CardData[];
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
