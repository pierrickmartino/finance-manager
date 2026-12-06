'use client';

import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import { STEP_LINK_CLASS, TILE_CLASS } from '@/components/surface';
import { leftOutForFx } from '@/lib/reporting/drill-summary';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import type { TimeAxis } from '@/server/services/reporting/query';
import {
  barLabel,
  spendingBars,
  spendingInsight,
  type InsightFlow,
  type MonthFlow,
} from '@/lib/reporting/overview';
import { SectionTitle } from '../section-title';
import { FigureLink } from './figure-link';

type Money = (minor: number) => string;

/** What a card's figures leave out for want of an FX rate, when anything: as a Card says. */
function Unconverted({ count, className }: { count: number; className: string }) {
  if (count <= 0) return null;
  return <p className={`text-sm ${className}`}>{leftOutForFx(count, 'Transaction')}</p>;
}

interface SpendingChartProps {
  months: MonthFlow[];
  /** The period of the Card's rows, which the caption names. */
  period: TimeAxis;
  money: Money;
}

/**
 * Each full period's spending as a bar against the dashed average line, the latest lit in the
 * ramp's light step, the others a deeper one.
 */
function SpendingChart({ months, period, money }: SpendingChartProps) {
  const chart = spendingBars(months);
  if (!chart) return null;
  const { bars, average, averageShare } = chart;
  // The months are the last complete ones whatever the page's Period, so the caption says which.
  const count = bars.length;
  const caption = `Spent per ${period}, last ${count} complete ${period}${count === 1 ? '' : 's'}`;
  const label = `${caption}: ${bars.map((bar) => `${bar.label} ${money(bar.expense)}`).join(', ')}. Average ${money(Math.round(average))}.`;
  return (
    <figure className="mt-5 flex flex-col">
      <figcaption className="flex items-baseline justify-between text-xs text-muted">
        <span>{caption}</span>
        <span>
          Average <span className="tabular-nums">{money(Math.round(average))}</span>
        </span>
      </figcaption>
      <div role="img" aria-label={label} className="relative mt-2 flex h-28 items-end gap-1.5">
        <div
          aria-hidden
          className="absolute inset-x-0 border-t border-dashed border-faint"
          style={{ bottom: `${averageShare * 100}%` }}
        />
        {bars.map((bar) => (
          <div
            key={bar.label}
            title={`${bar.label}: ${money(bar.expense)}`}
            className={`flex-1 rounded-t-sm ${bar.isLatest ? 'bg-ramp-2' : 'bg-ramp-4'}`}
            style={{ height: `${Math.max(2, bar.share * 100)}%` }}
          />
        ))}
      </div>
      {/* Contained, so many labels (a day's each) truncate rather than widen the card. */}
      <div aria-hidden className="mt-1.5 flex gap-1.5 text-xs text-muted contain-inline-size">
        {bars.map((bar) => (
          <span
            key={bar.label}
            className={`flex-1 truncate text-center ${bar.isLatest ? 'font-medium text-ink' : ''}`}
          >
            {barLabel(bar.label, period)}
          </span>
        ))}
      </div>
    </figure>
  );
}

/**
 * How the latest full month compares, as a quiet tile under the statement: one sentence, each full
 * month's spending against the average, then a plain link to that month's Transactions.
 */
export function InsightCard({
  flow,
  unconvertedCount = 0,
}: {
  flow: InsightFlow;
  /** Transactions left out of its figures for want of an FX rate. */
  unconvertedCount?: number;
}) {
  const fmt = useFormatter();
  const money: Money = (minor) => fmt.amount(minor, { currency: BASE_CURRENCY, isWhole: true });
  const insight = spendingInsight(flow.months, flow.period);
  if (!insight) return null;
  const [before, change, after] = insight.detail;
  return (
    <section aria-labelledby="overview-insight" className={`${TILE_CLASS} flex flex-col`}>
      <SectionTitle level="h2" id="overview-insight">
        {insight.headline}
      </SectionTitle>
      <p className="mt-2 max-w-prose text-ink-soft">
        {before}
        <FigureLink href={flow.changeHref}>{change}</FigureLink>
        {after}
      </p>
      <Unconverted count={unconvertedCount} className="mt-2 text-warning" />
      <SpendingChart months={flow.months} period={flow.period} money={money} />
      {flow.latestHref && (
        <Link href={flow.latestHref} className={`${STEP_LINK_CLASS} mt-4 self-start`}>
          See the Transactions
          <span aria-hidden className="text-muted">
            →
          </span>
        </Link>
      )}
    </section>
  );
}
