'use client';

import Link from 'next/link';
import type { ReactElement } from 'react';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from '@/app/analytics/card/chart-tooltip';
import { ROVING_BARS_HINT, ScaleLine, useRovingBars } from '@/components/interval-bars-parts';
import { axisLabels } from '@/lib/reporting/axis-labels';
import { useTapToShow } from '@/app/analytics/card/use-plot-pointer';
import { useFormatter } from '@/components/formatter-provider';
import { BASE_CURRENCY } from '@/lib/currency';
import {
  intervalBars,
  isIntervalLabelled,
  type IntervalBar,
  type LinkedInterval,
} from '@/lib/reporting/interval-bars';
import { intervalNoun } from '@/lib/reporting/interval-scale';

/**
 * A Payee's or a Tag's net by Interval (docs/design-system/charts.md, "Charts"): one bar per Interval in
 * neutral ink over a `rule-strong` zero line, money out up and an Interval with a positive net
 * below; a partial Interval (the first, cut short, or the running one "to date") is hatched, as a
 * partial Interval, under a dashed line naming the largest Interval of money out. Hovering,
 * focusing or tapping a bar shows its Interval and amount on a plate; each bar opens the
 * Transactions behind it (on a touch screen, the first tap shows the plate and the second opens
 * it). The bars take Tab once and the arrow keys walk them (ADR-0034).
 */

interface IntervalBarChartProps {
  /** Whose net it draws: the Payee's or the Tag's name. */
  name: string;
  intervals: LinkedInterval[];
}

/** An amount in the Base currency, as every Payee total and Tag total. */
function useMoney(): (minor: number) => string {
  const fmt = useFormatter();
  return (minor) => fmt.amount(minor, { currency: BASE_CURRENCY });
}

export function IntervalBarChart({ name, intervals }: IntervalBarChartProps): ReactElement {
  const money = useMoney();
  const fmt = useFormatter();
  const { zeroTop, topMinor, bars } = intervalBars(intervals);
  const { active, chartProps, itemProps, linkClick } = useTapToShow();
  const { rowProps, barProps } = useRovingBars(bars.length);

  return (
    <figure aria-label={`${name} by ${intervalNoun(intervals)}`} className="px-4 pt-2 pb-3">
      <figcaption className="sr-only">{ROVING_BARS_HINT}</figcaption>
      <div className="relative h-72 pt-10" {...chartProps}>
        <div className="relative flex h-full gap-1" {...rowProps}>
          {topMinor > 0 && (
            <ScaleLine label={fmt.amount(topMinor, { currency: BASE_CURRENCY, isWhole: true })} />
          )}
          <span
            aria-hidden
            className="absolute inset-x-0 border-t border-rule-strong"
            style={{ top: `${zeroTop}%` }}
          />
          {bars.map((bar, i) => (
            <Link
              key={bar.key}
              href={bar.href}
              onClick={linkClick(i)}
              {...itemProps(i)}
              {...barProps(i)}
              aria-label={`${bar.name}: ${money(bar.valueMinor)}`}
              className="group/bar relative h-full min-w-0 flex-1 rounded-sm"
            >
              <BarMark bar={bar} />
            </Link>
          ))}
        </div>
        {active !== null && bars[active] && (
          <IntervalPlate bar={bars[active]} index={active} count={bars.length} />
        )}
      </div>
      <IntervalLabels intervals={intervals} />
    </figure>
  );
}

interface IntervalPlateProps {
  bar: IntervalBar;
  /** Where the bar sits among `count`, to hang the plate over it. */
  index: number;
  count: number;
}

/** The picked Interval's name and amount, on the bars' `surface` plate. */
function IntervalPlate({ bar, index, count }: IntervalPlateProps) {
  const money = useMoney();
  const left = ((index + 0.5) / count) * 100;
  return (
    <div
      aria-hidden
      className={`pointer-events-none ${CHART_TOOLTIP_CLASS} ${tooltipSideClass(left)}`}
      style={{ left: `${left}%` }}
    >
      <p className="font-medium whitespace-nowrap text-ink">{bar.name}</p>
      <p className="mt-0.5 text-ink tabular-nums">{money(bar.valueMinor)}</p>
    </div>
  );
}

/**
 * The Interval labels under the plot: every one, or every other one counting back from the latest,
 * with the year on the first shown and where it turns ("Dec ’25", "Feb ’26").
 */
function IntervalLabels({ intervals }: { intervals: readonly LinkedInterval[] }) {
  const labels = axisLabels(intervals, isIntervalLabelled);
  return (
    <div aria-hidden className="mt-2 flex gap-1 text-xs text-muted">
      {intervals.map((interval, i) => (
        <span
          key={interval.key}
          className={`min-w-0 flex-1 text-center whitespace-nowrap ${labels[i] ? '' : 'invisible'}`}
        >
          {labels[i] || '·'}
        </span>
      ))}
    </div>
  );
}

/**
 * A partial Interval's fill: the same neutral ink, hatched, inside an outline of it (the Payees
 * and Tags pages stay out of the ramp).
 */
const PARTIAL_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(135deg, var(--color-ink-soft) 0 3px, transparent 3px 6px)',
};

/**
 * An Interval's bar: from the zero line up (money out) or down (a positive net), anchored to the
 * zero line so a tiny Interval's 2px stub never crosses it; hatched if partial. It stays slim and centred when
 * few Intervals leave it a wide slot.
 */
function BarMark({ bar }: { bar: IntervalBar }) {
  if (bar.height === 0) return null;
  const anchor = bar.isAboveZero
    ? { bottom: `${100 - bar.top - bar.height}%` }
    : { top: `${bar.top}%` };
  return (
    <span
      data-partial={bar.isPartial || undefined}
      className={`absolute inset-x-0 mx-auto max-w-24 group-hover/bar:opacity-80 ${
        bar.isPartial ? 'border border-ink-soft' : 'bg-ink-soft'
      } ${bar.isAboveZero ? 'rounded-t-sm' : 'rounded-b-sm'}`}
      style={{
        ...anchor,
        height: `max(2px, ${bar.height}%)`,
        ...(bar.isPartial ? PARTIAL_STYLE : {}),
      }}
    />
  );
}
