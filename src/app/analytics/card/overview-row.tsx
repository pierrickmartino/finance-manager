'use client';

import { Icon } from '@/components/app-shell/icon';
import Link from 'next/link';
import { useRef, useState, type KeyboardEvent } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { GO_LINK_CLASS, TILE_CLASS } from '@/components/surface';
import { leftOutForFx } from '@/lib/reporting/drill-summary';
import { BASE_CURRENCY } from '@/lib/currency';
import type { TimeAxis } from '@/lib/reporting/axes';
import { compactValue } from '@/lib/reporting/heatmap';
import { steppedIndex } from '@/lib/reporting/plot-pointer';
import {
  barLabel,
  latestFullIndex,
  periodsBefore,
  spendingBars,
  spendingInsight,
  type InsightFlow,
  type MonthFlow,
  type SpendingBar,
} from '@/lib/reporting/overview';
import { SectionTitle } from '../section-title';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from './chart-tooltip';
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

interface SpendingColumnProps {
  bar: SpendingBar;
  money: Money;
  /** The chart is one Tab stop: only the current bar takes Tab, the arrows reach the others. */
  isCurrent: boolean;
  onPick: (isPicked: boolean) => void;
}

/** One full period: its bar, opening what it spent, its amount over it when it is a marked one. */
function SpendingColumn({ bar, money, isCurrent, onPick }: SpendingColumnProps) {
  const drawn = (
    <span
      aria-hidden
      className={`relative block rounded-t-sm ${bar.isLatest ? 'bg-ramp-2' : 'bg-ramp-4'}`}
      style={{ height: `${Math.max(2, bar.share * 100)}%` }}
    >
      {bar.isMarked && (
        <span
          className={`absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-xs whitespace-nowrap tabular-nums ${bar.isLatest ? 'font-medium text-ink' : 'text-ink-soft'}`}
        >
          {compactValue(bar.spent, 'sum', true)}
        </span>
      )}
    </span>
  );
  const className = 'flex h-full flex-col justify-end px-1';
  if (!bar.href) return <span className={className}>{drawn}</span>;
  return (
    <Link
      href={bar.href}
      aria-label={`${bar.label}: ${money(bar.spent)}${bar.isMarked ? ` (${compactValue(bar.spent, 'sum', true)})` : ''}`}
      tabIndex={isCurrent ? 0 : -1}
      onMouseEnter={() => onPick(true)}
      onMouseLeave={() => onPick(false)}
      onFocus={() => onPick(true)}
      onBlur={() => onPick(false)}
      className={`${className} rounded-t-sm hover:opacity-80`}
    >
      {drawn}
    </Link>
  );
}

/** The picked bar's figures on a plate beside it: what it spent, and how much is Unclassified. */
function SpendingTooltip({ bar, x, money }: { bar: SpendingBar; x: number; money: Money }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none ${CHART_TOOLTIP_CLASS} ${tooltipSideClass(x)}`}
      style={{ left: `${x}%` }}
    >
      <p className="font-medium whitespace-nowrap text-ink">{bar.label}</p>
      <p className="whitespace-nowrap text-ink tabular-nums">{money(bar.spent)}</p>
      {bar.unclassified > 0 && (
        <p className="whitespace-nowrap text-warning tabular-nums">
          {money(bar.unclassified)} Unclassified
        </p>
      )}
    </div>
  );
}

/**
 * Each full period's spending as a bar against the dashed average line, the latest lit in the
 * ramp's light step, the others a deeper one; the latest, the highest and the lowest with their
 * amounts. Each bar opens what it spent; pointed at or focused, it shows its figures. The chart is
 * one Tab stop, its bars walked with the arrow keys (ADR-0034).
 */
function SpendingChart({ months, period, money }: SpendingChartProps) {
  const chart = spendingBars(months);
  const [current, setCurrent] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const list = useRef<HTMLOListElement>(null);
  if (!chart) return null;
  const { bars, average, averageShare } = chart;
  const count = bars.length;
  const stop = Math.min(current ?? count - 1, count - 1);
  const pickedBar = picked === null ? null : bars[picked];
  const unclassified = bars.reduce((sum, bar) => sum + bar.unclassified, 0);
  const onKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    const next = steppedIndex(event.key, stop, count);
    if (next === null) return;
    event.preventDefault();
    setCurrent(next);
    list.current?.querySelectorAll('a')[next]?.focus();
  };
  return (
    <figure className="mt-6 flex grow flex-col">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-muted">
        {/* The months are the last complete ones whatever the page's Period, so it says so. */}
        <span>{`Spent per ${period}, last ${count} complete ${period}s, whatever the Period`}</span>
        <span>
          Average of {periodsBefore(count - 1, period)}{' '}
          <span className="tabular-nums">{money(Math.round(average))}</span>
        </span>
      </figcaption>
      {/* At least 112px, and the height the aside beside the Card leaves it. */}
      <div className="relative mt-8 min-h-28 grow">
        <div
          aria-hidden
          className="absolute inset-x-0 border-t border-dashed border-faint"
          style={{ bottom: `${averageShare * 100}%` }}
        />
        <ol
          ref={list}
          aria-label={`Spent per ${period}. Arrow keys move between bars.`}
          onKeyDown={onKeyDown}
          data-testid="spending-bars"
          // The space between bars is theirs to hit: on a phone each still offers 24px.
          className="absolute -inset-x-1 inset-y-0 flex"
        >
          {bars.map((bar, i) => (
            <li key={bar.label} className="h-full min-w-0 flex-1">
              <SpendingColumn
                bar={bar}
                money={money}
                isCurrent={i === stop}
                onPick={(isPicked) => {
                  setPicked(isPicked ? i : null);
                  if (isPicked) setCurrent(i);
                }}
              />
            </li>
          ))}
        </ol>
        {pickedBar && (
          <SpendingTooltip bar={pickedBar} x={((picked! + 0.5) / count) * 100} money={money} />
        )}
      </div>
      {/* Contained, so many labels (a day's each) truncate rather than widen the card. */}
      <div aria-hidden className="-mx-1 mt-2 flex text-xs text-muted contain-inline-size">
        {bars.map((bar) => (
          <span
            key={bar.label}
            className={`flex-1 truncate text-center ${bar.isLatest ? 'font-medium text-ink' : ''}`}
          >
            {/* A phone's column fits a month's initial, never a clipped "M…". */}
            {period === 'month' && (
              <span className="sm:hidden">{barLabel(bar.label, period).slice(0, 1)}</span>
            )}
            <span className={period === 'month' ? 'hidden sm:inline' : ''}>
              {barLabel(bar.label, period)}
            </span>
          </span>
        ))}
      </div>
      {unclassified > 0 && (
        <p className="mt-3 text-xs text-muted">
          Includes {money(unclassified)} still Unclassified.
        </p>
      )}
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
    // It grows to the aside's foot, but never past what fits under the sticky header at once: a
    // focused bar taller than that would start beneath it.
    <section
      aria-labelledby="overview-insight"
      className={`${TILE_CLASS} flex max-h-160 grow flex-col`}
    >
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
        <Link href={flow.latestHref} className={`${GO_LINK_CLASS} mt-4 self-start`}>
          See {flow.months[latestFullIndex(flow.months)]?.label}&apos;s Transactions
          <Icon name="arrowRight" className="size-4 shrink-0 text-muted" />
        </Link>
      )}
    </section>
  );
}
